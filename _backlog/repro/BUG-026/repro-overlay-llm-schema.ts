/**
 * Repro for BUG-026 (P1): the LLM half of `generateCordisOverlayYaml`
 * (V2-04, still exported by `tools/export-overlay.ts` after V2-05) uses
 * `apiKey` / `model` config keys that DSH 0.3.0-rc.4 does not read.
 *
 * - llm-pi-ai expects `config.providers`; the generated top-level fields are
 *   ignored, so no gateway/model is configured.
 * - llm-deepseek expects `apiKeyEnv` + `models[]`; the generated keys are
 *   ignored and the default model catalog/apiKeyEnv stay in effect.
 *
 * Run: node _backlog/repro/BUG-026/repro-overlay-llm-schema.ts
 * Exit 1 = the bug reproduces.
 */
import { spawnSync } from 'node:child_process'
import { existsSync, readFileSync, realpathSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { parse } from 'yaml'

function findRepoRoot(start: string): string {
  let dir = start
  for (let i = 0; i < 12; i += 1) {
    if (existsSync(join(dir, 'tools', 'harness.ts'))) return dir
    const parent = dirname(dir)
    if (parent === dir) break
    dir = parent
  }
  throw new Error('repo root not found from ' + start)
}
const repoRoot = findRepoRoot(dirname(fileURLToPath(import.meta.url)))
const { generateCordisOverlayYaml } = await import(pathToFileURL(join(repoRoot, 'packages', 'dsh-deals-butler', 'src', 'engine', 'guard-policy.ts')).href)

const which = spawnSync('which', ['dsh'], { encoding: 'utf8' })
if (which.status !== 0) throw new Error('dsh not on PATH')
const dshRoot = dirname(dirname(realpathSync(which.stdout.trim())))
const piAiMod = await import(pathToFileURL(join(dshRoot, 'node_modules', '@deepseek-ai', 'dsh-llm-pi-ai', 'lib', 'index.js')).href)
const dsMod = await import(pathToFileURL(join(dshRoot, 'node_modules', '@deepseek-ai', 'dsh-llm-deepseek-api-key', 'lib', 'index.js')).href)

const failures: string[] = []

// 1) OpenAI-compatible gateway output
const piOverlay = generateCordisOverlayYaml({
  provider: 'openai-compatible', model: 'gpt-4.1-mini', apiKeyEnv: 'OPENAI_API_KEY', baseUrl: 'https://api.example.com/v1',
})
if (!piOverlay.ok) throw new Error('overlay generation failed: ' + piOverlay.reason)
const piEntries = parse(piOverlay.yaml)
const piEntry = piEntries.find((x: any) => x.id === 'llm-pi-ai')
const piValidated = piAiMod.Config(piEntry.config)
console.log('llm-pi-ai generated config keys:', JSON.stringify(Object.keys(piEntry.config)))
const piProviders = piValidated.providers.get()
console.log('llm-pi-ai validated providers:', JSON.stringify(piProviders), 'extra top-level keys:', Object.keys(piValidated).filter((k) => k !== 'providers').join(','))
if (Object.keys(piProviders).length === 0) {
  failures.push('llm-pi-ai: DSH Config resolves providers to {} — no custom gateway/model is configured')
}
if (piValidated.apiKey !== undefined || piValidated.model !== undefined) {
  failures.push('llm-pi-ai: unexpected top-level apiKey/model retained')
}

// 2) DeepSeek key output
const dsOverlay = generateCordisOverlayYaml({ provider: 'deepseek', model: 'deepseek-chat', apiKeyEnv: 'CUSTOM_DS_KEY' })
if (!dsOverlay.ok) throw new Error('overlay generation failed: ' + dsOverlay.reason)
const dsEntries = parse(dsOverlay.yaml)
const dsEntry = dsEntries.find((x: any) => x.id === 'llm-deepseek')
const dsValidated = dsMod.Config(dsEntry.config)
const dsApiKeyEnv = dsValidated.apiKeyEnv.get()
const dsModelIds = dsValidated.models.get().map((m: any) => m.id)
console.log('llm-deepseek generated config keys:', JSON.stringify(Object.keys(dsEntry.config)))
console.log('llm-deepseek validated apiKeyEnv:', dsApiKeyEnv, 'models:', JSON.stringify(dsModelIds))
if (dsApiKeyEnv !== 'CUSTOM_DS_KEY') failures.push(`llm-deepseek: apiKeyEnv is ${dsApiKeyEnv} instead of CUSTOM_DS_KEY`)
if (!dsModelIds.includes('deepseek-chat')) failures.push('llm-deepseek: requested model deepseek-chat is not in the effective model catalog ' + JSON.stringify(dsModelIds))

if (failures.length > 0) {
  console.error('REPRO FAIL:\n-' + failures.join('\n-'))
  process.exitCode = 1
} else {
  console.log('REPRO PASS: generated LLM overlay config is effective under the DSH 0.3.0-rc.4 schemas')
}
