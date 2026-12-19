/**
 * Strict TypeScript 检查 prototype-v2 全部源码与测试脚本。
 */
import path from 'node:path'
import { createRequire } from 'node:module'

const require = createRequire(import.meta.url)
const ts = require('typescript') as typeof import('typescript')

const PROTO_DIR = path.resolve(import.meta.dirname, '..')
const files = [
  path.join(PROTO_DIR, 'extract-snapshot.ts'),
  path.join(PROTO_DIR, 'generated-data.ts'),
  path.join(PROTO_DIR, 'quote-engine.ts'),
  path.join(PROTO_DIR, 'cross-links.ts'),
  path.join(PROTO_DIR, 'extensibility.ts'),
  path.join(PROTO_DIR, 'styles.ts'),
  path.join(PROTO_DIR, 'app.ts'),
  path.join(PROTO_DIR, 'build.ts'),
  path.join(PROTO_DIR, 'check/diff-engine.ts'),
  path.join(PROTO_DIR, 'check/red-team-e2e.ts'),
]

const options: import('typescript').CompilerOptions = {
  target: ts.ScriptTarget.ES2022,
  lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  types: ['node'],
  strict: true,
  noEmit: true,
  allowImportingTsExtensions: true,
  verbatimModuleSyntax: true,
  esModuleInterop: true,
  skipLibCheck: true,
}

const program = ts.createProgram(files, options)
const diagnostics = ts.getPreEmitDiagnostics(program)

if (diagnostics.length > 0) {
  for (const d of diagnostics) {
    const msg = ts.flattenDiagnosticMessageText(d.messageText, '\n')
    if (d.file && d.start !== undefined) {
      const { line, character } = d.file.getLineAndCharacterOfPosition(d.start)
      console.error(`${path.relative(PROTO_DIR, d.file.fileName)}:${line + 1}:${character + 1} - TS${d.code}: ${msg}`)
    } else {
      console.error(`TS${d.code}: ${msg}`)
    }
  }
  console.error(`error count ${diagnostics.length}`)
  process.exit(1)
}

console.log('error count 0')
