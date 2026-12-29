import test from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parse as parseYaml } from 'yaml'
import { prepareInheritedModelOverlay } from '../../tools/harness/default-model-inherit.ts'

function writeYamlFile(filePath: string, content: string) {
  writeFileSync(filePath, content, 'utf8')
}

test('extracts agent-default-model and llm-pi-ai from source web profile with home-level patch precedence and tolerates !!js tags', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-inherit-pi-'))
  const sourceHome = join(root, 'src-dsh')
  const targetHome = join(root, 'target-dsh')
  const webDir = join(sourceHome, 'profiles', 'web')
  try {
    mkdirSync(webDir, { recursive: true })
    mkdirSync(targetHome, { recursive: true })
    writeYamlFile(join(webDir, 'cordis.patch.yml'), `
- id: unrelated-plugin
  config:
    expr: !!js "process.env.FOO ?? 'bar'"
- id: llm-pi-ai
  config:
    providers:
      custom-gw:
        displayName: Custom GW
        apiKeyEnv: CUSTOM_GW_KEY
        api: openai-completions
        baseURL: https://gw.example.com/v1
        models:
          - id: gw-fast
            contextWindow: 128000
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: custom-gw
    model: gw-fast
    reasoningEffort: medium
`)
    writeYamlFile(join(sourceHome, 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: custom-gw
    model: gw-pro
    reasoningEffort: high
`)
    const result = prepareInheritedModelOverlay({
      targetHome,
      sourceDshHome: sourceHome,
      sourceProfile: 'web',
    })
    assert.equal(result.enabled, true)
    assert.ok(result.overlayPath && existsSync(result.overlayPath))
    assert.equal(result.summary.provider, 'custom-gw')
    assert.equal(result.summary.model, 'gw-pro')
    assert.equal(result.summary.reasoningEffort, 'high')
    assert.equal(result.summary.providerPlugin, undefined)

    const overlay = parseYaml(readFileSync(result.overlayPath!, 'utf8')) as any[]
    assert.equal(overlay.some((e) => e.id === 'unrelated-plugin'), false)
    const defaultRow = overlay.find((e) => e.id === 'agent-default-model')
    assert.deepEqual(defaultRow?.config, {
      provider: 'custom-gw',
      model: 'gw-pro',
      reasoningEffort: 'high',
    })
    const piRow = overlay.find((e) => e.id === 'llm-pi-ai')
    assert.equal(piRow?.config?.providers?.['custom-gw']?.apiKeyEnv, 'CUSTOM_GW_KEY')
    assert.equal((statSync(result.overlayPath!).mode & 0o777), 0o600)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('discovers external LLM provider plugin (e.g. dsh-agy-link) as host-only file:// insert with safe read-only overrides and copies cache files', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-inherit-agy-'))
  const sourceHome = join(root, 'src-dsh')
  const targetHome = join(root, 'target-dsh')
  const webDir = join(sourceHome, 'profiles', 'web')
  const agyPkgDir = join(webDir, 'node_modules', 'dsh-agy-link')
  const agyDistDir = join(agyPkgDir, 'dist')
  const agyStateDir = join(sourceHome, 'agy-link')
  try {
    mkdirSync(agyDistDir, { recursive: true })
    mkdirSync(agyStateDir, { recursive: true })
    mkdirSync(targetHome, { recursive: true })

    writeFileSync(join(webDir, 'package.json'), JSON.stringify({
      name: 'dsh-profile-web',
      dependencies: { 'dsh-agy-link': '0.6.180' },
      dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', 'dsh-agy-link'] } },
    }, null, 2))
    writeFileSync(join(agyPkgDir, 'package.json'), JSON.stringify({
      name: 'dsh-agy-link',
      version: '0.6.180',
      description: 'Google Antigravity (agy CLI) models for DeepSeek Harness',
      exports: { '.': './dist/index.js', './client': './dist/client.js' },
      peerDependencies: { '@deepseek-ai/dsh-llm': '^0.1.0' },
      dsh: { bundle: { patch: './cordis.patch.yml' }, client: { inject: ['slots', 'locale'], platform: 'web' } },
    }, null, 2))
    writeFileSync(join(agyDistDir, 'index.js'), 'export const name = "antigravity"; export function apply() {}\n')
    writeFileSync(join(agyDistDir, 'client.js'), '// must never be loaded via host-only insert\n')
    writeYamlFile(join(agyPkgDir, 'cordis.patch.yml'), `
- insert:
    - id: agy-link
      name: 'dsh-agy-link'
      config:
        enabled: !!js "process.env.DSH_AGY_ENABLED ?? 'true'"
        permissionMode: !!js "process.env.DSH_AGY_MODE ?? 'skip'"
`)
    writeYamlFile(join(webDir, 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: antigravity
    model: gemini-pro-orchestrator-neon
`)
    writeFileSync(join(agyStateDir, 'model-catalog.json'), '{"models":["gemini-pro-orchestrator-neon"]}\n')
    writeFileSync(join(agyStateDir, 'runtime-overrides.json'), JSON.stringify({
      defaultEffort: 'high',
      mcpBridge: false,
      mcpConfigScope: 'global',
      forwardSystemPrompt: false,
    }) + '\n')
    writeFileSync(join(agyStateDir, 'context-windows.json'), '{}\n')
    writeFileSync(join(agyStateDir, 'effort-unsupported.json'), '[]\n')
    writeFileSync(join(agyStateDir, 'agy-version-cache.json'), '{"version":"1.5.25"}\n')
    writeFileSync(join(agyStateDir, 'sessions.json'), '{"mustNotCopy":true}\n')

    const result = prepareInheritedModelOverlay({
      targetHome,
      sourceDshHome: sourceHome,
      sourceProfile: 'web',
    })
    assert.equal(result.enabled, true)
    assert.equal(result.summary.provider, 'antigravity')
    assert.equal(result.summary.model, 'gemini-pro-orchestrator-neon')
    assert.equal(result.summary.providerPlugin, 'dsh-agy-link')

    const overlay = parseYaml(readFileSync(result.overlayPath!, 'utf8')) as any[]
    const insertEntry = overlay.find((e) => Array.isArray(e?.insert))
    assert.ok(insertEntry, 'overlay must emit host-only insert entry')
    const agyRow = insertEntry.insert.find((r: any) => r.id === 'agy-link')
    const stageDir = join(targetHome, 'profiles', 'business-butler', '.inherited-providers', 'agy-link')
    const stagedHostFile = join(stageDir, 'dist', 'index.js')
    assert.equal(agyRow.name, pathToFileURL(stagedHostFile).href)
    assert.equal(existsSync(stagedHostFile), true, 'staged host entry must exist')
    assert.equal(lstatSync(stagedHostFile).isSymbolicLink(), false, 'staged host entry must be a plain copy')
    assert.equal(existsSync(join(stageDir, 'dist', 'client.js')), false, 'client.js must not be staged')

    const stagedManifestPath = join(stageDir, 'package.json')
    assert.equal(existsSync(stagedManifestPath), true, 'staged package.json must exist')
    assert.equal(lstatSync(stagedManifestPath).isSymbolicLink(), false, 'staged package.json must be a plain file')
    const stagedManifest = JSON.parse(readFileSync(stagedManifestPath, 'utf8'))
    assert.equal(stagedManifest.peerDependencies?.['@deepseek-ai/dsh-llm'], '^0.1.0')
    assert.equal(stagedManifest.dsh, undefined, 'staged package.json must omit dsh field')
    assert.equal(stagedManifest.exports?.['./client'], undefined, 'staged package.json must omit ./client export')

    assert.equal(agyRow.config.imageTool, false)
    assert.equal(agyRow.config.askTool, false)
    assert.equal(agyRow.config.mcpBridge, true)
    assert.equal(agyRow.config.mcpConfigScope, 'acp')
    assert.equal(agyRow.config.mcpBridgeScope, 'all')
    assert.equal(agyRow.config.forwardSystemPrompt, true)
    assert.equal(agyRow.config.syncAccountCustomizations, false)

    for (const file of ['model-catalog.json', 'runtime-overrides.json', 'context-windows.json', 'effort-unsupported.json', 'agy-version-cache.json']) {
      const dst = join(targetHome, 'agy-link', file)
      assert.equal(existsSync(dst), true, `expected ${file} copied`)
      assert.equal(lstatSync(dst).isSymbolicLink(), false, `${file} must be a plain copy, not a symlink`)
    }
    const copiedOverrides = JSON.parse(readFileSync(join(targetHome, 'agy-link', 'runtime-overrides.json'), 'utf8'))
    assert.equal(copiedOverrides.defaultEffort, 'high')
    assert.equal(copiedOverrides.mcpBridge, true)
    assert.equal(copiedOverrides.mcpConfigScope, 'acp')
    assert.equal(copiedOverrides.mcpBridgeScope, 'all')
    assert.equal(copiedOverrides.forwardSystemPrompt, true)
    assert.equal(copiedOverrides.imageTool, false)
    assert.equal(copiedOverrides.askTool, false)
    assert.equal(copiedOverrides.syncAccountCustomizations, false)
    assert.equal(existsSync(join(targetHome, 'agy-link', 'sessions.json')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('deepseek-official copies only its referenced API key, skips unrelated refs/records and host auth, preserves target auth, and never leaks secrets', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-inherit-creds-'))
  const sourceHome = join(root, 'src-dsh')
  const targetHome = join(root, 'target-dsh')
  const webDir = join(sourceHome, 'profiles', 'web')
  const SECRET = 'sk-super-secret-value-987654321'
  try {
    mkdirSync(webDir, { recursive: true })
    mkdirSync(targetHome, { recursive: true })
    writeYamlFile(join(webDir, 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: deepseek-official
    model: deepseek-flash
`)
    const srcCreds = `version: 1
refs:
  DEEPSEEK_API_KEY: ${SECRET}
  OPENROUTER_API_KEY: or-secret-value-111
records:
  host-authentication-token/device-credentials-src:
    token: src-host-token
  client-connection/browser-session:
    secret: src-browser-secret
  client-remote-connection/browser-session:
    secret: src-remote-secret
  llm-pi-ai/oauth-demo:
    access: oauth-tok
`
    writeYamlFile(join(sourceHome, '.credentials.yaml'), srcCreds)
    writeYamlFile(join(targetHome, '.credentials.yaml'), `version: 1
refs:
  EXISTING_LOCAL_KEY: local-keep
records:
  host-authentication-token/device-credentials-target:
    token: target-host-token
  client-connection/browser-session:
    secret: target-browser-secret
`)

    const result = prepareInheritedModelOverlay({
      targetHome,
      sourceDshHome: sourceHome,
      sourceProfile: 'web',
    })
    assert.equal(result.enabled, true)
    assert.equal(result.summary.syncedRefCount, 1)
    assert.equal(result.summary.syncedRecordCount, 0)
    assert.equal(JSON.stringify(result).includes(SECRET), false, 'summary must never leak secret values')

    const mergedPath = join(targetHome, '.credentials.yaml')
    assert.equal((statSync(mergedPath).mode & 0o777), 0o600)
    const merged = parseYaml(readFileSync(mergedPath, 'utf8')) as any
    assert.equal(merged.refs.DEEPSEEK_API_KEY, SECRET)
    assert.equal(merged.refs.OPENROUTER_API_KEY, undefined)
    assert.equal(merged.refs.EXISTING_LOCAL_KEY, 'local-keep')
    assert.equal(merged.records['host-authentication-token/device-credentials-target']?.token, 'target-host-token')
    assert.equal(merged.records['client-connection/browser-session']?.secret, 'target-browser-secret')
    assert.equal(merged.records['host-authentication-token/device-credentials-src'], undefined)
    assert.equal(merged.records['client-remote-connection/browser-session'], undefined)
    assert.equal(merged.records['llm-pi-ai/oauth-demo'], undefined)
    assert.equal(merged.records['deepseek-account-platform/default'], undefined)
    assert.equal(readFileSync(join(sourceHome, '.credentials.yaml'), 'utf8'), srcCreds, 'source .credentials.yaml must remain untouched')
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('deepseek-account copies only its account grant records and no API-key refs or unrelated records', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-inherit-account-'))
  const sourceHome = join(root, 'src-dsh')
  const targetHome = join(root, 'target-dsh')
  const webDir = join(sourceHome, 'profiles', 'web')
  try {
    mkdirSync(webDir, { recursive: true })
    mkdirSync(targetHome, { recursive: true })
    writeYamlFile(join(webDir, 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: deepseek-account
    model: deepseek-flash
- id: llm-deepseek-account
  name: '@deepseek-ai/dsh-llm-deepseek-account'
`)
    writeYamlFile(join(sourceHome, '.credentials.yaml'), `version: 1
refs:
  DEEPSEEK_API_KEY: sk-unused-by-account
records:
  deepseek-account-platform/default:
    kind: grant
    payload:
      token: account-token
  deepseek-account-platform/device:
    kind: grant
    payload:
      id: device-id
  llm-pi-ai/oauth-demo:
    kind: grant
    payload:
      token: pi-oauth
  host-authentication-token/device-credentials-src:
    kind: grant
    payload:
      token: host-auth
`)
    const result = prepareInheritedModelOverlay({ targetHome, sourceDshHome: sourceHome, sourceProfile: 'web' })
    assert.equal(result.enabled, true)
    assert.equal(result.summary.syncedRefCount, 0)
    assert.equal(result.summary.syncedRecordCount, 2)
    const merged = parseYaml(readFileSync(join(targetHome, '.credentials.yaml'), 'utf8')) as any
    assert.equal(merged.refs.DEEPSEEK_API_KEY, undefined)
    assert.equal(merged.records['deepseek-account-platform/default']?.kind, 'grant')
    assert.equal(merged.records['deepseek-account-platform/device']?.kind, 'grant')
    assert.equal(merged.records['llm-pi-ai/oauth-demo'], undefined)
    assert.equal(merged.records['host-authentication-token/device-credentials-src'], undefined)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('pi-ai selection narrows the providers map and copies only that provider ref and OAuth record', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-inherit-pi-allowlist-'))
  const sourceHome = join(root, 'src-dsh')
  const targetHome = join(root, 'target-dsh')
  const webDir = join(sourceHome, 'profiles', 'web')
  try {
    mkdirSync(webDir, { recursive: true })
    mkdirSync(targetHome, { recursive: true })
    writeYamlFile(join(webDir, 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: custom-gw
    model: gw-fast
- id: llm-pi-ai
  name: '@deepseek-ai/dsh-llm-pi-ai'
  config:
    providers:
      custom-gw:
        apiKeyEnv: CUSTOM_GW_KEY
        api: openai-completions
        baseURL: https://gw.example.com/v1
      other-gw:
        apiKeyEnv: OTHER_GW_KEY
        api: openai-completions
        baseURL: https://other.example.com/v1
`)
    writeYamlFile(join(sourceHome, '.credentials.yaml'), `version: 1
refs:
  CUSTOM_GW_KEY: custom-secret
  OTHER_GW_KEY: other-secret
  UNUSED_KEY: unused-secret
records:
  llm-pi-ai/custom-gw:
    kind: grant
    payload:
      token: custom-oauth
  llm-pi-ai/other-gw:
    kind: grant
    payload:
      token: other-oauth
  mcp-client/foo:
    kind: grant
    payload:
      token: mcp-token
`)
    const result = prepareInheritedModelOverlay({ targetHome, sourceDshHome: sourceHome, sourceProfile: 'web' })
    assert.equal(result.enabled, true)
    assert.equal(result.summary.syncedRefCount, 1)
    assert.equal(result.summary.syncedRecordCount, 1)
    const overlay = parseYaml(readFileSync(result.overlayPath!, 'utf8')) as any[]
    const piRow = overlay.find((entry) => entry.id === 'llm-pi-ai')
    assert.deepEqual(Object.keys(piRow?.config?.providers ?? {}), ['custom-gw'])
    const merged = parseYaml(readFileSync(join(targetHome, '.credentials.yaml'), 'utf8')) as any
    assert.equal(merged.refs.CUSTOM_GW_KEY, 'custom-secret')
    assert.equal(merged.refs.OTHER_GW_KEY, undefined)
    assert.equal(merged.refs.UNUSED_KEY, undefined)
    assert.equal(merged.records['llm-pi-ai/custom-gw']?.kind, 'grant')
    assert.equal(merged.records['llm-pi-ai/other-gw'], undefined)
    assert.equal(merged.records['mcp-client/foo'], undefined)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('credentials are not copied when there is no selected default provider', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-inherit-no-provider-'))
  const sourceHome = join(root, 'src-dsh')
  const targetHome = join(root, 'target-dsh')
  try {
    mkdirSync(join(sourceHome, 'profiles', 'web'), { recursive: true })
    mkdirSync(targetHome, { recursive: true })
    writeYamlFile(join(sourceHome, '.credentials.yaml'), `version: 1
refs:
  DEEPSEEK_API_KEY: sk-not-selected
records:
  deepseek-account-platform/default:
    kind: grant
    payload:
      token: not-selected
`)
    const result = prepareInheritedModelOverlay({ targetHome, sourceDshHome: sourceHome, sourceProfile: 'web' })
    assert.equal(result.enabled, false)
    assert.equal(result.overlayPath, null)
    assert.equal(result.summary.syncedRefCount, 0)
    assert.equal(result.summary.syncedRecordCount, 0)
    assert.equal(existsSync(join(targetHome, '.credentials.yaml')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('invalid source credentials warn without claiming success or copying a secret', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-inherit-bad-source-creds-'))
  const sourceHome = join(root, 'src-dsh')
  const targetHome = join(root, 'target-dsh')
  const webDir = join(sourceHome, 'profiles', 'web')
  try {
    mkdirSync(webDir, { recursive: true })
    mkdirSync(targetHome, { recursive: true })
    writeYamlFile(join(webDir, 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: deepseek-official
    model: deepseek-flash
`)
    writeYamlFile(join(sourceHome, '.credentials.yaml'), 'version: 1\nrefs: [\n  broken\n')
    const result = prepareInheritedModelOverlay({ targetHome, sourceDshHome: sourceHome, sourceProfile: 'web' })
    assert.equal(result.enabled, true)
    assert.equal(result.summary.syncedRefCount, 0)
    assert.ok(result.warnings.length > 0, 'bad credentials must surface a warning')
    assert.ok(result.warnings.some((warning) => warning.includes('.credentials.yaml')), 'warning must name the unreadable file')
    assert.equal(existsSync(join(targetHome, '.credentials.yaml')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('invalid target credentials warn and are never overwritten', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-inherit-bad-target-creds-'))
  const sourceHome = join(root, 'src-dsh')
  const targetHome = join(root, 'target-dsh')
  const webDir = join(sourceHome, 'profiles', 'web')
  const targetCreds = 'version: 1\nrefs: [\n  broken\n'
  try {
    mkdirSync(webDir, { recursive: true })
    mkdirSync(targetHome, { recursive: true })
    writeYamlFile(join(webDir, 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: deepseek-official
    model: deepseek-flash
`)
    writeYamlFile(join(sourceHome, '.credentials.yaml'), 'version: 1\nrefs:\n  DEEPSEEK_API_KEY: sk-existing-source\n')
    writeYamlFile(join(targetHome, '.credentials.yaml'), targetCreds)
    const result = prepareInheritedModelOverlay({ targetHome, sourceDshHome: sourceHome, sourceProfile: 'web' })
    assert.equal(result.summary.syncedRefCount, 0)
    assert.ok(result.warnings.some((warning) => warning.includes('target-dsh') || warning.includes('.credentials.yaml')))
    assert.equal(readFileSync(join(targetHome, '.credentials.yaml'), 'utf8'), targetCreds)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('returns disabled cleanly when sourceDshHome is absent or has no model/credential config', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-inherit-empty-'))
  const targetHome = join(root, 'target-dsh')
  try {
    mkdirSync(targetHome, { recursive: true })
    const missing = prepareInheritedModelOverlay({
      targetHome,
      sourceDshHome: join(root, 'does-not-exist'),
      sourceProfile: 'web',
    })
    assert.equal(missing.enabled, false)
    assert.equal(missing.overlayPath, null)
    assert.equal(missing.summary.syncedRefCount, 0)

    const emptySrc = join(root, 'empty-src')
    mkdirSync(join(emptySrc, 'profiles', 'web'), { recursive: true })
    writeYamlFile(join(emptySrc, 'profiles', 'web', 'cordis.patch.yml'), '- id: locale\n  config:\n    preference: zh\n')
    const emptyRes = prepareInheritedModelOverlay({
      targetHome,
      sourceDshHome: emptySrc,
      sourceProfile: 'web',
    })
    assert.equal(emptyRes.enabled, false)
    assert.equal(emptyRes.overlayPath, null)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('BUG-301: rejects traversal/invalid pkgName, symlinked target credentials, and symlinked external provider entry', () => {
  // 1. Traversal / invalid pkgName in dsh.profile.bundles
  for (const badPkg of ['../../../../escaped-pkg', '/etc/escaped-pkg', 'foo\\bar', 'foo\0bar', 'unscoped/nested', '@scope/..', '..']) {
    const root = mkdtempSync(join(tmpdir(), 'deals-inherit-pkg-traversal-'))
    const sourceHome = join(root, 'src-dsh')
    const targetHome = join(root, 'target-dsh')
    const webDir = join(sourceHome, 'profiles', 'web')
    try {
      mkdirSync(webDir, { recursive: true })
      mkdirSync(targetHome, { recursive: true })
      writeFileSync(join(webDir, 'package.json'), JSON.stringify({
        name: 'dsh-profile-web',
        dsh: { profile: { bundles: [badPkg] } },
      }, null, 2))
      writeYamlFile(join(webDir, 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: escaped
    model: m1
`)
      assert.throws(
        () => prepareInheritedModelOverlay({ targetHome, sourceDshHome: sourceHome, sourceProfile: 'web' }),
        /Invalid package name|escapes node_modules/,
        `expected pkgName ${JSON.stringify(badPkg)} to be rejected loudly`,
      )
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }

  // 2. Symlinked target .credentials.yaml must be refused loudly without reading external secrets
  {
    const root = mkdtempSync(join(tmpdir(), 'deals-inherit-dst-symlink-'))
    const sourceHome = join(root, 'src-dsh')
    const targetHome = join(root, 'target-dsh')
    const webDir = join(sourceHome, 'profiles', 'web')
    const outsideCreds = join(root, 'outside-creds.yaml')
    try {
      mkdirSync(webDir, { recursive: true })
      mkdirSync(targetHome, { recursive: true })
      writeYamlFile(join(webDir, 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: deepseek-official
    model: deepseek-flash
`)
      writeYamlFile(join(sourceHome, '.credentials.yaml'), 'version: 1\nrefs:\n  DEEPSEEK_API_KEY: sk-src-valid-123456\n')
      writeYamlFile(outsideCreds, 'version: 1\nrefs:\n  EXTERNAL_SECRET: sk-external-exfil\n')
      symlinkSync(outsideCreds, join(targetHome, '.credentials.yaml'))
      assert.throws(
        () => prepareInheritedModelOverlay({ targetHome, sourceDshHome: sourceHome, sourceProfile: 'web' }),
        /symlink/i,
      )
      assert.equal(readFileSync(outsideCreds, 'utf8').includes('sk-src-valid-123456'), false)
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }

  // 3. External provider whose host entry lib/index.js is a symlink must fail loudly
  {
    const root = mkdtempSync(join(tmpdir(), 'deals-inherit-entry-symlink-'))
    const sourceHome = join(root, 'src-dsh')
    const targetHome = join(root, 'target-dsh')
    const webDir = join(sourceHome, 'profiles', 'web')
    const pkgDir = join(webDir, 'node_modules', 'sym-provider')
    const outsideEntry = join(root, 'outside-index.js')
    try {
      mkdirSync(join(pkgDir, 'lib'), { recursive: true })
      mkdirSync(targetHome, { recursive: true })
      writeFileSync(outsideEntry, 'export const name = "symprov"; export function apply() {}\n')
      symlinkSync(outsideEntry, join(pkgDir, 'lib', 'index.js'))
      writeFileSync(join(webDir, 'package.json'), JSON.stringify({
        name: 'dsh-profile-web',
        dependencies: { 'sym-provider': '1.0.0' },
        dsh: { profile: { bundles: ['sym-provider'] } },
      }, null, 2))
      writeFileSync(join(pkgDir, 'package.json'), JSON.stringify({
        name: 'sym-provider',
        version: '1.0.0',
        exports: { '.': './lib/index.js' },
        peerDependencies: { '@deepseek-ai/dsh-llm': '^0.1.0' },
      }, null, 2))
      writeYamlFile(join(webDir, 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: sym-provider
    model: m1
`)
      assert.throws(
        () => prepareInheritedModelOverlay({ targetHome, sourceDshHome: sourceHome, sourceProfile: 'web' }),
        /staged host entry|regular file|symlink/i,
      )
      const stageDir = join(targetHome, 'profiles', 'business-butler', '.inherited-providers', 'sym-provider')
      assert.equal(existsSync(stageDir), false, 'failed staging must not leave partial staged directory behind')
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }
})

test('overrideProvider and overrideModel switch external default to a single llm-pi-ai provider or built-in deepseek-official', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-inherit-override-'))
  const sourceHome = join(root, 'src-dsh')
  const targetPi = join(root, 'target-pi')
  const targetBuiltin = join(root, 'target-builtin')
  const webDir = join(sourceHome, 'profiles', 'web')
  try {
    mkdirSync(webDir, { recursive: true })
    mkdirSync(targetPi, { recursive: true })
    mkdirSync(targetBuiltin, { recursive: true })
    writeYamlFile(join(webDir, 'cordis.patch.yml'), `
- id: llm-pi-ai
  config:
    providers:
      custom-gw:
        apiKeyEnv: CUSTOM_GW_KEY
        api: openai-completions
        baseURL: https://gw.example.com/v1
        models:
          - id: gw-fast
      other-gw:
        apiKeyEnv: OTHER_GW_KEY
        api: openai-completions
        baseURL: https://other.example.com/v1
        models:
          - id: other-fast
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: antigravity
    model: gemini-pro-orchestrator-neon
`)
    writeYamlFile(join(sourceHome, '.credentials.yaml'), `
version: 1
refs:
  CUSTOM_GW_KEY: sk-custom-secret-1
  OTHER_GW_KEY: sk-other-secret-2
  DEEPSEEK_API_KEY: sk-ds-secret-3
records: {}
`)

    const piRes = prepareInheritedModelOverlay({
      targetHome: targetPi,
      sourceDshHome: sourceHome,
      sourceProfile: 'web',
      overrideProvider: 'custom-gw',
      overrideModel: 'gw-fast',
    })
    assert.equal(piRes.enabled, true)
    assert.equal(piRes.summary.provider, 'custom-gw')
    assert.equal(piRes.summary.model, 'gw-fast')
    assert.equal(piRes.summary.providerPlugin, undefined)
    assert.equal(piRes.summary.syncedRefCount, 1)
    assert.equal(existsSync(join(targetPi, 'profiles', 'business-butler', '.inherited-providers')), false)
    const piOverlay = parseYaml(readFileSync(piRes.overlayPath!, 'utf8')) as Array<{ id?: string; config?: Record<string, unknown> }>
    assert.equal(piOverlay.find((e) => e.id === 'agent-default-model')?.config?.provider, 'custom-gw')
    assert.equal(piOverlay.find((e) => e.id === 'agent-default-model')?.config?.model, 'gw-fast')
    const piProviders = (piOverlay.find((e) => e.id === 'llm-pi-ai')?.config?.providers ?? {}) as Record<string, unknown>
    assert.deepEqual(Object.keys(piProviders), ['custom-gw'])
    const piCreds = parseYaml(readFileSync(join(targetPi, '.credentials.yaml'), 'utf8')) as { refs: Record<string, string> }
    assert.deepEqual(Object.keys(piCreds.refs), ['CUSTOM_GW_KEY'])

    const dsRes = prepareInheritedModelOverlay({
      targetHome: targetBuiltin,
      sourceDshHome: sourceHome,
      sourceProfile: 'web',
      overrideProvider: 'deepseek-official',
      overrideModel: 'deepseek-chat',
    })
    assert.equal(dsRes.enabled, true)
    assert.equal(dsRes.summary.provider, 'deepseek-official')
    assert.equal(dsRes.summary.model, 'deepseek-chat')
    assert.equal(dsRes.summary.syncedRefCount, 1)
    const dsOverlay = parseYaml(readFileSync(dsRes.overlayPath!, 'utf8')) as Array<{ id?: string; config?: Record<string, unknown> }>
    assert.equal(dsOverlay.find((e) => e.id === 'agent-default-model')?.config?.provider, 'deepseek-official')
    assert.equal(dsOverlay.find((e) => e.id === 'agent-default-model')?.config?.model, 'deepseek-chat')
    const dsCreds = parseYaml(readFileSync(join(targetBuiltin, '.credentials.yaml'), 'utf8')) as { refs: Record<string, string> }
    assert.deepEqual(Object.keys(dsCreds.refs), ['DEEPSEEK_API_KEY'])

    assert.throws(
      () => prepareInheritedModelOverlay({ targetHome: targetPi, sourceDshHome: sourceHome, overrideProvider: 'custom-gw' }),
      /overrideProvider.*overrideModel|together/i,
    )
    assert.throws(
      () => prepareInheritedModelOverlay({ targetHome: targetPi, sourceDshHome: sourceHome, overrideModel: 'gw-fast' }),
      /overrideProvider.*overrideModel|together/i,
    )
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('external CLI auth provider (dsh-agy-link) marks externalCliAuth and does not warn when .credentials.yaml holds only unrelated keys', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-inherit-agy-cli-auth-'))
  const sourceHome = join(root, 'src-dsh')
  const targetHome = join(root, 'target-dsh')
  const webDir = join(sourceHome, 'profiles', 'web')
  const agyPkgDir = join(webDir, 'node_modules', 'dsh-agy-link')
  const agyDistDir = join(agyPkgDir, 'dist')
  try {
    mkdirSync(agyDistDir, { recursive: true })
    mkdirSync(targetHome, { recursive: true })

    writeFileSync(join(webDir, 'package.json'), JSON.stringify({
      name: 'dsh-profile-web',
      dependencies: { 'dsh-agy-link': '0.6.200' },
      dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', 'dsh-agy-link'] } },
    }, null, 2))
    writeFileSync(join(agyPkgDir, 'package.json'), JSON.stringify({
      name: 'dsh-agy-link',
      version: '0.6.200',
      description: 'Google Antigravity (agy CLI) models for DeepSeek Harness',
      exports: { '.': './dist/index.js', './client': './dist/client.js' },
      peerDependencies: { '@deepseek-ai/dsh-llm': '^0.1.0' },
      dsh: { bundle: { patch: './cordis.patch.yml' }, client: { inject: ['slots', 'locale'], platform: 'web' } },
    }, null, 2))
    writeFileSync(join(agyDistDir, 'index.js'), 'export const name = "antigravity"; export function apply() {}\n')
    writeYamlFile(join(agyPkgDir, 'cordis.patch.yml'), `
- insert:
    - id: agy-link
      name: 'dsh-agy-link'
      config:
        enabled: 'true'
`)
    writeYamlFile(join(webDir, 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: antigravity
    model: gemini-pro-orchestrator-neon
`)
    writeYamlFile(join(sourceHome, '.credentials.yaml'), `version: 1
refs:
  DEEPSEEK_API_KEY: sk-unrelated-ds
  OPENROUTER_API_KEY: sk-unrelated-or
records: {}
`)

    const result = prepareInheritedModelOverlay({
      targetHome,
      sourceDshHome: sourceHome,
      sourceProfile: 'web',
    })
    assert.equal(result.enabled, true)
    assert.equal(result.summary.providerPlugin, 'dsh-agy-link')
    assert.equal(result.summary.externalCliAuth, true)
    assert.equal(result.summary.syncedRefCount, 0)
    assert.equal(result.summary.syncedRecordCount, 0)
    assert.deepEqual(result.warnings, [])
    assert.equal(existsSync(join(targetHome, '.credentials.yaml')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('preferBuiltinDeepSeek prioritizes deepseek-official over third-party profile default, copies only DEEPSEEK_API_KEY, and cleans stale .inherited-providers', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-inherit-prefer-ds-'))
  const sourceHome = join(root, 'src-dsh')
  const targetHome = join(root, 'target-dsh')
  const webDir = join(sourceHome, 'profiles', 'web')
  const agyPkgDir = join(webDir, 'node_modules', 'dsh-agy-link')
  const agyDistDir = join(agyPkgDir, 'dist')
  const staleDir = join(targetHome, 'profiles', 'business-butler', '.inherited-providers', 'agy-link')
  try {
    mkdirSync(agyDistDir, { recursive: true })
    mkdirSync(staleDir, { recursive: true })
    writeFileSync(join(staleDir, 'stale.js'), '// stale provider copy\n')

    writeFileSync(join(webDir, 'package.json'), JSON.stringify({
      name: 'dsh-profile-web',
      dependencies: { 'dsh-agy-link': '0.6.200' },
      dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', 'dsh-agy-link'] } },
    }, null, 2))
    writeFileSync(join(agyPkgDir, 'package.json'), JSON.stringify({
      name: 'dsh-agy-link',
      version: '0.6.200',
      description: 'Google Antigravity (agy CLI) models for DeepSeek Harness',
      exports: { '.': './dist/index.js' },
      peerDependencies: { '@deepseek-ai/dsh-llm': '^0.1.0' },
      dsh: { bundle: { patch: './cordis.patch.yml' } },
    }, null, 2))
    writeFileSync(join(agyDistDir, 'index.js'), 'export const name = "antigravity"; export function apply() {}\n')
    writeYamlFile(join(agyPkgDir, 'cordis.patch.yml'), `
- insert:
    - id: agy-link
      name: 'dsh-agy-link'
      config:
        enabled: 'true'
`)
    writeYamlFile(join(webDir, 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: antigravity
    model: gemini-pro-orchestrator-neon
`)
    writeYamlFile(join(sourceHome, '.credentials.yaml'), `version: 1
refs:
  DEEPSEEK_API_KEY: sk-ds-primary
  OPENROUTER_API_KEY: sk-openrouter-skip
records: {}
`)

    const result = prepareInheritedModelOverlay({
      targetHome,
      sourceDshHome: sourceHome,
      sourceProfile: 'web',
      preferBuiltinDeepSeek: true,
    })
    assert.equal(result.enabled, true)
    assert.equal(result.summary.provider, 'deepseek-official')
    assert.equal(result.summary.model, 'deepseek-flash')
    assert.equal(result.summary.providerPlugin, undefined)
    assert.equal(result.summary.externalCliAuth, undefined)
    assert.equal(result.summary.syncedRefCount, 1)
    assert.equal(result.summary.syncedRecordCount, 0)
    assert.deepEqual(result.warnings, [])

    const overlayText = readFileSync(result.overlayPath!, 'utf8')
    const overlay = parseYaml(overlayText) as Array<{ id?: string; insert?: unknown[]; config?: Record<string, unknown> }>
    assert.equal(overlay.some((entry) => Array.isArray(entry.insert)), false)
    assert.equal(overlayText.includes('agy-link'), false)
    assert.deepEqual(overlay.find((entry) => entry.id === 'agent-default-model')?.config, {
      provider: 'deepseek-official',
      model: 'deepseek-flash',
    })

    const creds = parseYaml(readFileSync(join(targetHome, '.credentials.yaml'), 'utf8')) as { refs: Record<string, string> }
    assert.deepEqual(Object.keys(creds.refs), ['DEEPSEEK_API_KEY'])
    assert.equal(existsSync(join(targetHome, 'profiles', 'business-butler', '.inherited-providers')), false)
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})

test('preferBuiltinDeepSeek covers fresh DSH user without agent-default-model, account-only DeepSeek, preserving DeepSeek model choice, and fallback when absent', () => {
  const root = mkdtempSync(join(tmpdir(), 'deals-inherit-prefer-ds-cases-'))
  try {
    // 1. Fresh DSH user: no web/cordis.patch.yml at all, only DEEPSEEK_API_KEY
    {
      const sourceHome = join(root, 'fresh-src')
      const targetHome = join(root, 'fresh-target')
      mkdirSync(join(sourceHome, 'profiles', 'web'), { recursive: true })
      mkdirSync(targetHome, { recursive: true })
      writeYamlFile(join(sourceHome, '.credentials.yaml'), 'version: 1\nrefs:\n  DEEPSEEK_API_KEY: sk-fresh\nrecords: {}\n')
      const res = prepareInheritedModelOverlay({
        targetHome,
        sourceDshHome: sourceHome,
        sourceProfile: 'web',
        preferBuiltinDeepSeek: true,
      })
      assert.equal(res.enabled, true)
      assert.equal(res.summary.provider, 'deepseek-official')
      assert.equal(res.summary.model, 'deepseek-flash')
      assert.equal(res.summary.syncedRefCount, 1)
      assert.equal(res.summary.syncedRecordCount, 0)
    }

    // 2. Account-only DeepSeek when web profile points to antigravity
    {
      const sourceHome = join(root, 'acct-src')
      const targetHome = join(root, 'acct-target')
      mkdirSync(join(sourceHome, 'profiles', 'web'), { recursive: true })
      mkdirSync(targetHome, { recursive: true })
      writeYamlFile(join(sourceHome, 'profiles', 'web', 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: antigravity
    model: gemini-pro-orchestrator-neon
`)
      writeYamlFile(join(sourceHome, '.credentials.yaml'), `version: 1
refs:
  OPENROUTER_API_KEY: sk-skip
records:
  deepseek-account-platform/default:
    kind: grant
    payload:
      token: acct-token
`)
      const res = prepareInheritedModelOverlay({
        targetHome,
        sourceDshHome: sourceHome,
        sourceProfile: 'web',
        preferBuiltinDeepSeek: true,
      })
      assert.equal(res.enabled, true)
      assert.equal(res.summary.provider, 'deepseek-account')
      assert.equal(res.summary.model, 'deepseek-flash')
      assert.equal(res.summary.syncedRefCount, 0)
      assert.equal(res.summary.syncedRecordCount, 1)
    }

    // 3. Preserves user's DeepSeek official model and reasoningEffort
    {
      const sourceHome = join(root, 'pro-src')
      const targetHome = join(root, 'pro-target')
      mkdirSync(join(sourceHome, 'profiles', 'web'), { recursive: true })
      mkdirSync(targetHome, { recursive: true })
      writeYamlFile(join(sourceHome, 'profiles', 'web', 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: deepseek-official
    model: deepseek-v4-pro
    reasoningEffort: high
`)
      writeYamlFile(join(sourceHome, '.credentials.yaml'), 'version: 1\nrefs:\n  DEEPSEEK_API_KEY: sk-pro\nrecords: {}\n')
      const res = prepareInheritedModelOverlay({
        targetHome,
        sourceDshHome: sourceHome,
        sourceProfile: 'web',
        preferBuiltinDeepSeek: true,
      })
      assert.equal(res.enabled, true)
      assert.equal(res.summary.provider, 'deepseek-official')
      assert.equal(res.summary.model, 'deepseek-v4-pro')
      assert.equal(res.summary.reasoningEffort, 'high')
      const overlay = parseYaml(readFileSync(res.overlayPath!, 'utf8')) as Array<{ id?: string; config?: Record<string, unknown> }>
      assert.deepEqual(overlay.find((entry) => entry.id === 'agent-default-model')?.config, {
        provider: 'deepseek-official',
        model: 'deepseek-v4-pro',
        reasoningEffort: 'high',
      })
    }

    // 4. Preserves deepseek-account selection when both official key and account record exist
    {
      const sourceHome = join(root, 'both-src')
      const targetHome = join(root, 'both-target')
      mkdirSync(join(sourceHome, 'profiles', 'web'), { recursive: true })
      mkdirSync(targetHome, { recursive: true })
      writeYamlFile(join(sourceHome, 'profiles', 'web', 'cordis.patch.yml'), `
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: deepseek-account
    model: deepseek-v4-pro
`)
      writeYamlFile(join(sourceHome, '.credentials.yaml'), `version: 1
refs:
  DEEPSEEK_API_KEY: sk-also-present
records:
  deepseek-account-platform/default:
    kind: grant
    payload:
      token: acct-token
`)
      const res = prepareInheritedModelOverlay({
        targetHome,
        sourceDshHome: sourceHome,
        sourceProfile: 'web',
        preferBuiltinDeepSeek: true,
      })
      assert.equal(res.enabled, true)
      assert.equal(res.summary.provider, 'deepseek-account')
      assert.equal(res.summary.model, 'deepseek-v4-pro')
      assert.equal(res.summary.syncedRefCount, 0)
      assert.equal(res.summary.syncedRecordCount, 1)
    }

    // 5. Fallback to configured llm-pi-ai provider when no built-in DeepSeek credentials exist
    {
      const sourceHome = join(root, 'fallback-src')
      const targetHome = join(root, 'fallback-target')
      mkdirSync(join(sourceHome, 'profiles', 'web'), { recursive: true })
      mkdirSync(targetHome, { recursive: true })
      writeYamlFile(join(sourceHome, 'profiles', 'web', 'cordis.patch.yml'), `
- id: llm-pi-ai
  config:
    providers:
      custom-gw:
        apiKeyEnv: CUSTOM_GW_KEY
        api: openai-completions
        baseURL: https://gw.example.com/v1
- id: agent-default-model
  name: '@deepseek-ai/dsh-agent-default-model'
  config:
    provider: custom-gw
    model: gw-fast
`)
      writeYamlFile(join(sourceHome, '.credentials.yaml'), 'version: 1\nrefs:\n  CUSTOM_GW_KEY: sk-gw\nrecords: {}\n')
      const res = prepareInheritedModelOverlay({
        targetHome,
        sourceDshHome: sourceHome,
        sourceProfile: 'web',
        preferBuiltinDeepSeek: true,
      })
      assert.equal(res.enabled, true)
      assert.equal(res.summary.provider, 'custom-gw')
      assert.equal(res.summary.model, 'gw-fast')
      assert.equal(res.summary.syncedRefCount, 1)
    }
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
})
