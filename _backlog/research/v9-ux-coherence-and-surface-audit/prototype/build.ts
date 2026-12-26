/**
 * V9 Single-File Offline HTML Baseline Builder
 * - Extracts real data from `deals-workspace/生意管家/` via real engine functions
 * - Compiles real `packages/dsh-deals-butler/src/engine/quote-core.ts` (zero-dependency BigInt math)
 * - Outputs strict-CSP, zero-external-request `v9-coherence-prototype.html`
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { extractV9Data } from './extract-data.ts'
import { V9_CSS } from './styles.ts'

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
const OUT_HTML = path.join(ROOT, 'v9-coherence-prototype.html')

const summary = await extractV9Data()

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
    const msg = errors
      .map((d) => (typeof d.messageText === 'string' ? d.messageText : JSON.stringify(d.messageText)))
      .join('; ')
    throw new Error(`${label} 编译失败：${msg}`)
  }
  return result.outputText
    .replace(/^"use strict";\s*Object\.defineProperty\(exports,\s*"__esModule",\s*\{\s*value:\s*true\s*\}\);\s*/m, '')
    .trim()
}

const orderedModules: ReadonlyArray<readonly [string, string]> = [
  ['./generated-data.ts', path.join(ROOT, 'generated-data.ts')],
  ['./quote-core.ts', path.join(ENGINE_DIR, 'quote-core.ts')],
  ['./app.ts', path.join(ROOT, 'app.ts')],
]

const modInit = orderedModules.map(([key]) => `  '${key}': { exports: {} },`).join('\n')
const modBodies = orderedModules
  .map(
    ([key, file]) =>
      `{ const exports = __mods['${key}'].exports; const require = __require; ${transpileFile(file, key)} }`,
  )
  .join('\n')

const bundleJs = `'use strict';
const __mods = {
${modInit}
};
const __require = (id) => {
  if (id.includes('generated-data')) return __mods['./generated-data.ts'].exports;
  if (id.includes('quote-core')) return __mods['./quote-core.ts'].exports;
  if (id.includes('app')) return __mods['./app.ts'].exports;
  throw new Error('Unknown module in V9 bundle: ' + id);
};
${modBodies}
__mods['./app.ts'].exports.mountV9Prototype(document.getElementById('root'));
`

if (/(?:[A-Za-z]:[\\/]Users[\\/]|\/(?:Users|home)\/)(?!(?:boss|user|example|Shared)(?:[\\/]|$))/.test(bundleJs)) {
  throw new Error('Refusing to emit HTML: detected private host path!')
}

const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:"
const html = [
  '<!doctype html>',
  '<html lang="zh-CN" data-theme="light">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">',
  `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
  '<title>生意管家 V9 · 跨页体验收口与防困惑基线原型</title>',
  `<style>${V9_CSS}</style>`,
  '</head>',
  '<body><div id="root"></div>',
  `<script>${bundleJs.replace(/<\/script/gi, '<\\/script')}</script>`,
  '</body></html>',
  '',
].join('\n')

fs.writeFileSync(OUT_HTML, html, 'utf8')
console.log(
  `build-v9: wrote ${OUT_HTML} (${Buffer.byteLength(html)} bytes; ${summary.dealsCount} deals, ${summary.quotesCount} quotes, ${summary.sourceCount} files, ${summary.evidenceCount} originals, deduped ${summary.dedupedRemoved})`,
)
