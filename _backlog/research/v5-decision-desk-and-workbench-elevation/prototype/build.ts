/**
 * V5 single-file offline HTML baseline build script.
 * Compiles real zero-dep engine modules (`risks.ts`, `quote-core.ts`, `rules-core.ts`)
 * plus extracted demo snapshot data (`generated-data.ts`) and V5 interactive views (`app.ts`)
 * into a strict-CSP, zero-external-request HTML file: `prototype/decision-desk-v5.html`.
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { extractSnapshotFile } from './extract-snapshot.ts'
import { PROTO_CSS } from './styles.ts'

interface TsApi {
  ScriptTarget: { ES2022: number }
  ModuleKind: { CommonJS: number }
  DiagnosticCategory: { Error: number }
  transpileModule(
    source: string,
    options: Record<string, unknown>,
  ): { outputText: string; diagnostics?: { category: number; messageText: unknown }[] }
}

function findRepoRoot(start: string): string {
  let dir = path.resolve(start)
  while (true) {
    if (fs.existsSync(path.join(dir, 'packages/dsh-deals-butler/package.json'))) return dir
    const parent = path.dirname(dir)
    if (parent === dir) throw new Error(`Cannot locate repository root from ${start}`)
    dir = parent
  }
}

const require = createRequire(import.meta.url)
const ts = require('typescript') as TsApi
const ROOT = import.meta.dirname
const REPO_ROOT = findRepoRoot(ROOT)
const ENGINE_DIR = path.join(REPO_ROOT, 'packages/dsh-deals-butler/src/engine')
const OUT_HTML = path.join(ROOT, 'decision-desk-v5.html')

const extracted = await extractSnapshotFile()

function transpileFile(filePath: string, label: string): string {
  const source = fs.readFileSync(filePath, 'utf8')
  const result = ts.transpileModule(source, {
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.CommonJS,
      strict: true,
      esModuleInterop: true,
    },
  })
  const errors = (result.diagnostics ?? []).filter((d) => d.category === ts.DiagnosticCategory.Error)
  if (errors.length > 0) {
    throw new Error(`${label} 编译失败：${JSON.stringify(errors)}`)
  }
  return result.outputText
    .replace(/^"use strict";\s*Object\.defineProperty\(exports,\s*"__esModule",\s*\{\s*value:\s*true\s*\}\);\s*/m, '')
    .trim()
}

const bundleJs = `'use strict';
const __mods = {
  './generated-data.ts': { exports: {} },
  './risks.ts': { exports: {} },
  './quote-core.ts': { exports: {} },
  './rules-core.ts': { exports: {} },
  './app.ts': { exports: {} },
};
const __require = (id) => {
  if (id.includes('quote-core')) return __mods['./quote-core.ts'].exports;
  if (id.includes('rules-core')) return __mods['./rules-core.ts'].exports;
  if (id.includes('risks')) return __mods['./risks.ts'].exports;
  const key = id.endsWith('.ts') ? id : id + '.ts';
  if (!__mods[key]) throw new Error('Unknown module: ' + id);
  return __mods[key].exports;
};
{ const exports = __mods['./generated-data.ts'].exports; const require = __require; ${transpileFile(path.join(ROOT, 'generated-data.ts'), 'generated-data.ts')} }
{ const exports = __mods['./risks.ts'].exports; const require = __require; ${transpileFile(path.join(ENGINE_DIR, 'risks.ts'), 'risks.ts')} }
{ const exports = __mods['./quote-core.ts'].exports; const require = __require; ${transpileFile(path.join(ENGINE_DIR, 'quote-core.ts'), 'quote-core.ts')} }
{ const exports = __mods['./rules-core.ts'].exports; const require = __require; ${transpileFile(path.join(ENGINE_DIR, 'rules-core.ts'), 'rules-core.ts')} }
{ const exports = __mods['./app.ts'].exports; const require = __require; ${transpileFile(path.join(ROOT, 'app.ts'), 'app.ts')} }
__mods['./app.ts'].exports.mountDecisionDeskV5(document.getElementById('root'));
`

const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:"
const html = [
  '<!doctype html>',
  '<html lang="zh-CN" data-theme="light">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">',
  `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
  '<title>生意管家 V5 · 决策研判与工作台精修 HTML 底站</title>',
  `<style>${PROTO_CSS}</style>`,
  '</head>',
  '<body><div id="root"></div>',
  `<script>${bundleJs.replace(/<\/script/gi, '<\\/script')}</script>`,
  '</body></html>',
  '',
].join('\n')

fs.writeFileSync(OUT_HTML, html, 'utf8')
process.stdout.write(
  `Built ${OUT_HTML} (${Buffer.byteLength(html)} bytes; ${extracted.tableCount} tables, ${extracted.docCount} docs, ${extracted.evidenceCount} verified originals)\n`,
)
