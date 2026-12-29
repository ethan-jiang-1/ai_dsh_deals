import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import test from 'node:test'
import ts from 'typescript'

function diagnoseSnippetLines(snippet: string): ReadonlyMap<number, string[]> {
  const virtualFile = resolve(process.cwd(), 'packages/dsh-deals-butler/src/client/__virtual_union_probe__.ts')
  const options: ts.CompilerOptions = {
    target: ts.ScriptTarget.ES2022,
    module: ts.ModuleKind.NodeNext,
    moduleResolution: ts.ModuleResolutionKind.NodeNext,
    strict: true,
    noEmit: true,
    skipLibCheck: true,
    allowImportingTsExtensions: true,
  }
  const baseHost = ts.createCompilerHost(options)
  const sf = ts.createSourceFile(virtualFile, snippet, ts.ScriptTarget.ES2022, true, ts.ScriptKind.TS)
  const host: ts.CompilerHost = {
    ...baseHost,
    getSourceFile(fileName, languageVersion) {
      if (resolve(fileName) === virtualFile) return sf
      return baseHost.getSourceFile(fileName, languageVersion)
    },
    fileExists(fileName) {
      return resolve(fileName) === virtualFile || baseHost.fileExists(fileName)
    },
    readFile(fileName) {
      return resolve(fileName) === virtualFile ? snippet : baseHost.readFile(fileName)
    },
  }
  const program = ts.createProgram([virtualFile], options, host)
  const byLine = new Map<number, string[]>()
  for (const d of ts.getPreEmitDiagnostics(program)) {
    if (!d.file || resolve(d.file.fileName) !== virtualFile || d.start === undefined) continue
    const line = sf.getLineAndCharacterOfPosition(d.start).line + 1
    const msg = ts.flattenDiagnosticMessageText(d.messageText, '\n')
    const bucket = byLine.get(line)
    if (bucket) bucket.push(msg)
    else byLine.set(line, [msg])
  }
  return byLine
}

const BASE_OFFICIAL = `id: 'o1', packageName: '@local/o1', tier: 1 as const, bossVisible: true, bossNameKey: 'a', bossDescKey: 'b', itLabel: 'c', trackLabel: 'd', color: '#000', glyph: 'g', enGlyph: 'g', kind: 'crm' as const,`
const BASE_CUSTOM = `id: 'c1', serverName: 'srv', displayName: 'srv', tools: [],`

test('OfficialConnectorItem and CustomMcpItem discriminated unions reject illegal states and accept legal states', () => {
  const legalDecls: readonly string[] = [
    `export const oUninstalled: OfficialConnectorItem = { ${BASE_OFFICIAL} phase: 'uninstalled', enabledForTurn: false, bundleStatus: 'missing' }`,
    `export const oConnected: OfficialConnectorItem = { ${BASE_OFFICIAL} phase: 'connected', enabledForTurn: true, bundleStatus: 'enabled' }`,
    `export const oDisconnected: OfficialConnectorItem = { ${BASE_OFFICIAL} phase: 'disconnected', enabledForTurn: false, bundleStatus: 'installed' }`,
    `export const cHttpOn: CustomMcpItem = { ${BASE_CUSTOM} transport: 'streamable-http', url: 'https://example.com', enabled: true, phase: 'connected', enabledForTurn: true }`,
    `export const cFailed: CustomMcpItem = { ${BASE_CUSTOM} transport: 'streamable-http', url: 'https://example.com', enabled: true, phase: 'failed', enabledForTurn: false, error: 'boom' }`,
    `export const cStdio: CustomMcpItem = { ${BASE_CUSTOM} transport: 'stdio', command: 'npx srv', enabled: false, phase: 'disconnected', enabledForTurn: false }`,
  ]
  const illegalCases: ReadonlyArray<readonly [string, string]> = [
    ['official disconnected + enabledForTurn:true', `export const bad0: OfficialConnectorItem = { ${BASE_OFFICIAL} phase: 'disconnected', enabledForTurn: true }`],
    ['official uninstalled + bundleStatus:enabled', `export const bad1: OfficialConnectorItem = { ${BASE_OFFICIAL} phase: 'uninstalled', enabledForTurn: false, bundleStatus: 'enabled' }`],
    ['custom stdio + url', `export const bad2: CustomMcpItem = { ${BASE_CUSTOM} transport: 'stdio', url: 'https://example.com', enabled: false, phase: 'disconnected', enabledForTurn: false }`],
    ['custom failed + enabledForTurn:true', `export const bad3: CustomMcpItem = { ${BASE_CUSTOM} transport: 'streamable-http', enabled: true, phase: 'failed', enabledForTurn: true }`],
    ['custom connected + enabled:false', `export const bad4: CustomMcpItem = { ${BASE_CUSTOM} transport: 'streamable-http', enabled: false, phase: 'connected', enabledForTurn: false }`],
  ]

  const lines: string[] = [`import type { OfficialConnectorItem, CustomMcpItem } from './connector-model.ts'`]
  const legalLines = new Set<number>()
  for (const decl of legalDecls) {
    lines.push(decl)
    legalLines.add(lines.length)
  }
  const illegalLineEntries: Array<{ readonly label: string; readonly line: number }> = []
  for (const [label, decl] of illegalCases) {
    lines.push(decl)
    illegalLineEntries.push({ label, line: lines.length })
  }

  const diagsByLine = diagnoseSnippetLines(lines.join('\n'))
  const legalErrors: string[] = []
  for (const [line, msgs] of diagsByLine) {
    if (line === 1 || legalLines.has(line)) legalErrors.push(`line ${line}: ${msgs.join('; ')}`)
  }
  assert.deepEqual(legalErrors, [], `legal states must compile cleanly, got: ${legalErrors.join(' | ')}`)

  for (const { label, line } of illegalLineEntries) {
    assert.ok((diagsByLine.get(line)?.length ?? 0) > 0, `expected TS diagnostic for illegal state: ${label}`)
  }
})
