#!/usr/bin/env node
import { spawnSync } from 'node:child_process'
import { existsSync, lstatSync, mkdirSync, readFileSync, realpathSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, isAbsolute, join, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs } from 'node:util'
import { repoPnpmStoreEnv } from './pnpm-store.ts'
import { shouldInheritDefaultModel } from './inherit-policy.ts'
import { compileCacheEnv } from '../test/compile-cache.ts'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..')
const pluginDir = join(repoRoot, 'packages', 'dsh-deals-butler')
const defaultHome = join(repoRoot, 'runtime', 'harness-home')
const defaultProfile = 'business-butler'
const defaultRunPort = '3087'
const demoDataDir = join(repoRoot, 'deals-workspace', '生意管家')
const harnessOverlay = join(repoRoot, 'tools', 'harness', 'harness.patch.yml')
const pluginPackageName = JSON.parse(readFileSync(join(pluginDir, 'package.json'), 'utf8')).name
// Shipped DSH profile templates plus the Electron-owned desktop profile and the
// CLI's management command name. These are never valid targets for this tool.
const reservedProfiles = new Set(['web', 'headless', 'acp', 'sdk', 'sdk-preset', 'sdk-minimal', 'cua-mcp', 'desktop', 'plugin', 'tui'])

function usage() {
  console.log(`Usage:
  node tools/harness/harness.ts setup [--profile <name>] [--home <dir>] [--reuse-existing]
  node tools/harness/harness.ts start [--profile <name>] [--home <dir>] [--port <port>] [--open] [--inherit-default-model] [--no-inherit-model]
  node tools/harness/harness.ts doctor [--profile <name>] [--home <dir>] [--json] [--require-profile]

setup  Create the dedicated harness profile (from the shipped web template)
       and install this workspace's plugin into it. Refuses to replace an
       existing profile directory. An existing profile in a shared DSH home
       is modified only with explicit --reuse-existing; shipped DSH profiles
       (web, desktop, sdk, ...) are always refused.
start  Start that dedicated harness on port ${defaultRunPort} by default
       (override with DEALS_RUN_PORT or --port; --port 0 lets the OS assign
       a free port, so another DSH Web UI can keep its port). It prints
       the URL without opening a browser; pass --open to open the default
       browser. Applies tools/harness/harness.patch.yml to keep the landing view clear
       of automatic model-credential onboarding. For the default repository
       home (runtime/harness-home/), DSH's built-in DeepSeek provider
       (deepseek-official / deepseek-account) is inherited read-only from ~/.dsh
       first when credentials exist (falling back to ~/.dsh's configured default
       model otherwise; only the selected provider's credential references are
       copied), unless --no-inherit-model (or DEALS_INHERIT_DEFAULT_MODEL=0) is
       passed. Custom --home runs stay keyless unless --inherit-default-model
       (or DEALS_INHERIT_DEFAULT_MODEL=1) is passed.

Defaults: profile=${defaultProfile}, home=${defaultHome}, port=${defaultRunPort} (0 = OS-assigned)
The default home is isolated under this repository; re-running setup there
updates its own harness without --reuse-existing.`)
}

function expandHome(value: string): string {
  if (value === '~') return process.env.HOME ?? value
  if (value.startsWith('~/')) return join(process.env.HOME ?? '', value.slice(2))
  return value
}

function resolveHome(value: string): string {
  return resolve(isAbsolute(value) ? value : join(repoRoot, value))
}

/** Return the first lexical component that is a symlink or resolves elsewhere. */
function symlinkedPathComponent(value: string): string | null {
  let current = resolve(value)
  while (true) {
    try {
      const entry = lstatSync(current)
      if (entry.isSymbolicLink()) return current
      if (realpathSync(current) !== current) return current
      return null
    } catch (error) {
      if (error && typeof error === 'object' && (error as NodeJS.ErrnoException).code === 'ENOENT') {
        const parent = dirname(current)
        if (parent === current) return null
        current = parent
        continue
      }
      return current
    }
  }
}

const { values, positionals } = parseArgs({
  options: {
    profile: { type: 'string' },
    home: { type: 'string' },
    'reuse-existing': { type: 'boolean' },
    'no-inherit-model': { type: 'boolean' },
    'inherit-default-model': { type: 'boolean' },
    port: { type: 'string' },
    open: { type: 'boolean' },
    json: { type: 'boolean' },
    'require-profile': { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  },
  allowPositionals: true,
})

if (values.help || positionals.length === 0) {
  usage()
  process.exit(values.help ? 0 : 1)
}

const command = positionals[0]
const profile = values.profile ?? defaultProfile
if (reservedProfiles.has(profile.toLowerCase())) {
  console.error(`Refusing to use the shipped profile "${profile}". Choose a dedicated profile name.`)
  process.exit(1)
}
const home = resolveHome(expandHome(values.home ?? defaultHome))
if (command === 'doctor') {
  const { runHarnessDoctor } = await import('./doctor.ts')
  const report = runHarnessDoctor({
    repoRoot,
    home,
    profile,
    requireProfile: values['require-profile'] === true,
  })
  if (values.json === true) {
    console.log(JSON.stringify(report, null, 2))
  } else {
    for (const item of report.checks) {
      const prefix = item.status === 'ok' ? 'ok' : item.status === 'warn' ? 'warn' : 'fail'
      console.log(`[${prefix}] ${item.name}: ${item.detail}${item.fix && item.status !== 'ok' ? ` — ${item.fix}` : ''}`)
    }
    console.log(`harness doctor: ${report.ok ? 'ok' : 'failed'} (read-only)`)
  }
  process.exit(report.ok ? 0 : 1)
}
const defaultHomePath = resolve(defaultHome)
const requestedHome = resolve(home)
let defaultHomeEntry = null
try {
  defaultHomeEntry = lstatSync(defaultHomePath)
} catch {
  // Missing default home is normal before the first setup.
}
let defaultHomeReal = null
if (defaultHomeEntry !== null) {
  try {
    defaultHomeReal = realpathSync(defaultHomePath)
  } catch {
    defaultHomeReal = null
  }
}
const defaultHomeUsesSymlink = defaultHomeEntry !== null
  && (defaultHomeEntry.isSymbolicLink() || (defaultHomeReal !== null && defaultHomeReal !== defaultHomePath))
const defaultHomeHasSymlinkAncestor = symlinkedPathComponent(defaultHomePath) !== null
if (requestedHome === defaultHomePath && (defaultHomeUsesSymlink || defaultHomeHasSymlinkAncestor)) {
  console.error(`Refusing to use the default harness home through a symlink (符号链接): ${defaultHomePath}`)
  console.error('The isolated repository home must be a real directory; replace the symlink before running setup/start.')
  process.exit(1)
}
const isolatedHome = requestedHome === defaultHomePath
const env: NodeJS.ProcessEnv = { ...process.env, ...compileCacheEnv(), DSH_HOME: home, ...repoPnpmStoreEnv(repoRoot) }

function runDsh(args: string[], { quiet = false, env: commandEnv = env } = {}) {
  const result = spawnSync('dsh', args, {
    cwd: repoRoot,
    env: commandEnv,
    encoding: 'utf8',
    stdio: quiet ? 'pipe' : 'inherit',
  })
  if (result.error) {
    console.error(`Unable to run dsh: ${result.error.message}`)
    process.exit(1)
  }
  if (result.status !== 0) {
    if (quiet) {
      if (result.stdout) process.stderr.write(result.stdout)
      if (result.stderr) process.stderr.write(result.stderr)
    }
    process.exit(result.status ?? 1)
  }
  return result
}

const profileDir = join(home, 'profiles', profile)
const profileManifest = join(profileDir, 'package.json')
if (isolatedHome && symlinkedPathComponent(join(home, 'profiles')) !== null) {
  console.error(`Refusing to write a profile through a symlinked profiles directory (符号链接): ${join(home, 'profiles')}`)
  process.exit(1)
}
if (isolatedHome && existsSync(profileDir)) {
  let profileEntry = null
  try {
    profileEntry = lstatSync(profileDir)
  } catch {
    profileEntry = null
  }
  let profileReal = null
  try {
    profileReal = realpathSync(profileDir)
  } catch {
    profileReal = null
  }
  const homeReal = defaultHomeReal ?? defaultHomePath
  if ((profileEntry !== null && profileEntry.isSymbolicLink())
    || (profileReal !== null && profileReal !== homeReal && !profileReal.startsWith(`${homeReal}${sep}`))) {
    console.error(`Refusing to use a symlinked or escaped profile inside the isolated harness home (符号链接): ${profileDir}`)
    process.exit(1)
  }
}

if (command === 'setup') {
  if (existsSync(profileDir) && !existsSync(profileManifest)) {
    console.error(`Profile directory exists but is not a DSH profile (missing package.json): ${profileDir}`)
    console.error('Refusing to replace it. Remove the directory or choose another profile name/home.')
    process.exit(1)
  }
  if (existsSync(profileDir) && !isolatedHome && values['reuse-existing'] !== true) {
    console.error(`Refusing to modify existing profile "${profile}" under ${home}.`)
    console.error('Pass --reuse-existing to explicitly allow installing the plugin into this existing profile.')
    console.error('Otherwise choose a new dedicated profile name or omit --home to use the isolated repository harness.')
    process.exit(1)
  }
  mkdirSync(home, { recursive: true })
  if (!existsSync(profileManifest)) {
    console.log(`Creating dedicated profile "${profile}" under ${home}`)
    runDsh(['--profile', profile, '--from-default-profile', 'web', '--dump-default-config'], { quiet: true })
  } else {
    console.log(`Using existing profile "${profile}" (not recreating it)`)
  }
  const profileManifestData = existsSync(profileManifest)
    ? JSON.parse(readFileSync(profileManifest, 'utf8'))
    : undefined
  if (profileManifestData?.dependencies?.[pluginPackageName] !== undefined) {
    // pnpm can treat an unchanged file: dependency as already installed, so
    // modified plugin files would stay stale in the profile. Reinstall it.
    console.log(`Refreshing installed plugin "${pluginPackageName}"...`)
    runDsh(['plugin', '--profile', profile, 'remove', pluginPackageName])
  }
  console.log('Installing the deals-butler plugin into the harness...')
  runDsh(['plugin', '--profile', profile, 'add', `file:${pluginDir}`])
  console.log('')
  console.log(`Harness home: ${home}`)
  console.log(`Profile:      ${profile}`)
  console.log('Next:         pnpm start')
  if (isolatedHome) {
    console.log('')
    console.log('This harness is isolated under the repository. Model login/credentials are configured inside this harness.')
  }
} else if (command === 'start') {
  if (!existsSync(profileManifest)) {
    console.error(`Harness profile not found: ${profile} under ${home}`)
    console.error('Run: pnpm harness setup')
    process.exit(1)
  }
  const startEnv = { ...env }
  if (typeof startEnv.DEALS_DATA_DIR !== 'string' || startEnv.DEALS_DATA_DIR.trim() === '') {
    startEnv.DEALS_DATA_DIR = demoDataDir
    if (typeof startEnv.DEALS_DEMO !== 'string' || startEnv.DEALS_DEMO.trim() === '') {
      startEnv.DEALS_DEMO = '1'
    }
  }
  const requestedPort = values.port ?? (startEnv.DEALS_RUN_PORT?.trim() || defaultRunPort)
  if (!/^\d{1,5}$/.test(requestedPort) || Number(requestedPort) > 65535) {
    console.error(`Invalid port "${requestedPort}". Use --port <0-65535> or DEALS_RUN_PORT=<0-65535>; 0 lets the OS assign a free port.`)
    process.exit(1)
  }
  console.log(`Starting harness "${profile}" from ${home}`)
  console.log(`Home panel data: ${startEnv.DEALS_DATA_DIR}`)
  const args = ['--profile', profile, '--patch', harnessOverlay]
  const shouldInherit = shouldInheritDefaultModel({
    explicitFlag: values['inherit-default-model'] === true,
    noInheritFlag: values['no-inherit-model'] === true,
    envValue: process.env.DEALS_INHERIT_DEFAULT_MODEL,
    defaultHome: isolatedHome,
  })
  if (shouldInherit) {
    const { prepareInheritedModelOverlay } = await import('./default-model-inherit.ts')
    const inherited = prepareInheritedModelOverlay({
      targetHome: home,
      targetProfile: profile,
      sourceDshHome: join(homedir(), '.dsh'),
      preferBuiltinDeepSeek: true,
    })
    if (inherited.overlayPath) {
      args.push('--patch', inherited.overlayPath)
    }
    for (const warning of inherited.warnings) console.error(warning)
    if (inherited.summary.provider || inherited.summary.model) {
      const pluginSuffix = inherited.summary.providerPlugin ? ` via ${inherited.summary.providerPlugin}` : ''
      const authSummary = inherited.summary.externalCliAuth
        ? 'external CLI auth; read-only from ~/.dsh'
        : `refs ${inherited.summary.syncedRefCount}, records ${inherited.summary.syncedRecordCount}; read-only from ~/.dsh`
      console.log(`Inherited default model: ${inherited.summary.provider ?? '—'} / ${inherited.summary.model ?? '—'}${pluginSuffix} (${authSummary})`)
      if (!inherited.summary.externalCliAuth && inherited.summary.syncedRefCount === 0 && inherited.summary.syncedRecordCount === 0) {
        console.error('deals-butler: no credentials were copied; configure the model in Settings or start with --no-inherit-model.')
      }
    }
  }
  args.push('--port', requestedPort)
  if (values.open !== true) args.push('--no-open')
  runDsh(args, { env: startEnv })
} else {
  console.error(`Unknown command: ${command}`)
  usage()
  process.exit(1)
}
