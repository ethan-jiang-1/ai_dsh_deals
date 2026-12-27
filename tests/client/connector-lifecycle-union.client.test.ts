import assert from 'node:assert/strict'
import { resolve } from 'node:path'
import test from 'node:test'
import ts from 'typescript'

function typeCheckSnippet(snippet: string): string[] {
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
  const host: ts.CompilerHost = {
    ...baseHost,
    getSourceFile(fileName, languageVersion) {
      if (resolve(fileName) === virtualFile) {
        return ts.createSourceFile(fileName, snippet, languageVersion, true, ts.ScriptKind.TS)
      }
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
  return ts.getPreEmitDiagnostics(program)
    .filter((d) => d.file && resolve(d.file.fileName) === virtualFile)
    .map((d) => ts.flattenDiagnosticMessageText(d.messageText, '\n'))
}

const BASE_OFFICIAL = `
  id: 'o1',
  packageName: '@local/o1',
  tier: 1 as const,
  bossVisible: true,
  bossNameKey: 'a',
  bossDescKey: 'b',
  itLabel: 'c',
  trackLabel: 'd',
  color: '#000',
  glyph: 'g',
  enGlyph: 'g',
  kind: 'crm' as const,
`

const BASE_CUSTOM = `
  id: 'c1',
  serverName: 'srv',
  displayName: 'srv',
  tools: [],
`

test('OfficialConnectorItem and CustomMcpItem discriminated unions reject illegal states and accept legal states', () => {
  const legal = typeCheckSnippet(`
    import type { OfficialConnectorItem, CustomMcpItem } from './connector-model.ts'
    export const oUninstalled: OfficialConnectorItem = { ${BASE_OFFICIAL} phase: 'uninstalled', enabledForTurn: false, bundleStatus: 'missing' }
    export const oConnected: OfficialConnectorItem = { ${BASE_OFFICIAL} phase: 'connected', enabledForTurn: true, bundleStatus: 'enabled' }
    export const oDisconnected: OfficialConnectorItem = { ${BASE_OFFICIAL} phase: 'disconnected', enabledForTurn: false, bundleStatus: 'installed' }
    export const cHttpOn: CustomMcpItem = { ${BASE_CUSTOM} transport: 'streamable-http', url: 'https://example.com', enabled: true, phase: 'connected', enabledForTurn: true }
    export const cFailed: CustomMcpItem = { ${BASE_CUSTOM} transport: 'streamable-http', url: 'https://example.com', enabled: true, phase: 'failed', enabledForTurn: false, error: 'boom' }
    export const cStdio: CustomMcpItem = { ${BASE_CUSTOM} transport: 'stdio', command: 'npx srv', enabled: false, phase: 'disconnected', enabledForTurn: false }
  `)
  assert.deepEqual(legal, [], `legal states must compile cleanly, got: ${legal.join('; ')}`)

  const cases: ReadonlyArray<readonly [string, string]> = [
    ['official disconnected + enabledForTurn:true', `export const x: OfficialConnectorItem = { ${BASE_OFFICIAL} phase: 'disconnected', enabledForTurn: true }`],
    ['official uninstalled + bundleStatus:enabled', `export const x: OfficialConnectorItem = { ${BASE_OFFICIAL} phase: 'uninstalled', enabledForTurn: false, bundleStatus: 'enabled' }`],
    ['custom stdio + url', `export const x: CustomMcpItem = { ${BASE_CUSTOM} transport: 'stdio', url: 'https://example.com', enabled: false, phase: 'disconnected', enabledForTurn: false }`],
    ['custom failed + enabledForTurn:true', `export const x: CustomMcpItem = { ${BASE_CUSTOM} transport: 'streamable-http', enabled: true, phase: 'failed', enabledForTurn: true }`],
    ['custom connected + enabled:false', `export const x: CustomMcpItem = { ${BASE_CUSTOM} transport: 'streamable-http', enabled: false, phase: 'connected', enabledForTurn: false }`],
  ]

  for (const [label, decl] of cases) {
    const diags = typeCheckSnippet(`import type { OfficialConnectorItem, CustomMcpItem } from './connector-model.ts'\n${decl}\n`)
    assert.ok(diags.length > 0, `expected TS diagnostic for illegal state: ${label}`)
  }
})
