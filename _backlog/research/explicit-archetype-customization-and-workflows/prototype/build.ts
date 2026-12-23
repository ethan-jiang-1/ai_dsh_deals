/**
 * Single-File Offline HTML Builder for Explicit 6+1 Archetypes & AX Prototype.
 * Compiles 5 real zero-dep engine modules directly from `packages/dsh-deals-butler/src/engine/`
 * plus the prototype modules into `explicit-archetypes-ax.html` with strict CSP.
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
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
const OUT_HTML = path.join(ROOT, 'explicit-archetypes-ax.html')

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
    const summary = errors
      .map((d) => (typeof d.messageText === 'string' ? d.messageText : JSON.stringify(d.messageText)))
      .join('; ')
    throw new Error(`${label} 编译失败：${summary}`)
  }
  return result.outputText
    .replace(/^"use strict";\s*Object\.defineProperty\(exports,\s*"__esModule",\s*\{\s*value:\s*true\s*\}\);\s*/m, '')
    .trim()
}

const ENGINE_MODULES = ['risks.ts', 'quote-core.ts', 'rules-core.ts', 'deal-finance-core.ts', 'deal-economics-core.ts'] as const
const PROTO_MODULES = ['blueprint-model.ts', 'app.ts'] as const

const bundleJs = `'use strict';
const __mods = {
  './risks.ts': { exports: {} },
  './quote-core.ts': { exports: {} },
  './rules-core.ts': { exports: {} },
  './deal-finance-core.ts': { exports: {} },
  './deal-economics-core.ts': { exports: {} },
  './blueprint-model.ts': { exports: {} },
  './app.ts': { exports: {} },
};
const __require = (id) => {
  if (id.includes('deal-economics-core')) return __mods['./deal-economics-core.ts'].exports;
  if (id.includes('deal-finance-core')) return __mods['./deal-finance-core.ts'].exports;
  if (id.includes('quote-core')) return __mods['./quote-core.ts'].exports;
  if (id.includes('rules-core')) return __mods['./rules-core.ts'].exports;
  if (id.includes('risks')) return __mods['./risks.ts'].exports;
  if (id.includes('blueprint-model')) return __mods['./blueprint-model.ts'].exports;
  const key = id.endsWith('.ts') ? id : id + '.ts';
  if (!__mods[key]) throw new Error('Unknown module: ' + id);
  return __mods[key].exports;
};
${ENGINE_MODULES.map((f) => `{ const exports = __mods['./${f}'].exports; const require = __require; ${transpileFile(path.join(ENGINE_DIR, f), f)} }`).join('\n')}
${PROTO_MODULES.map((f) => `{ const exports = __mods['./${f}'].exports; const require = __require; ${transpileFile(path.join(ROOT, f), f)} }`).join('\n')}
__mods['./app.ts'].exports.mountExplicitArchetypeApp(document.getElementById('root'));
`

const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:"
const html = [
  '<!doctype html>',
  '<html lang="zh-CN" data-theme="light">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">',
  `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
  '<title>6 类生意显性化蓝图 × Fresh Agent 体验 (AX) 底站</title>',
  `<style>${PROTO_CSS}</style>`,
  '</head>',
  '<body><div id="root"></div>',
  `<script>${bundleJs.replace(/<\/script/gi, '<\\/script')}</script>`,
  '</body></html>',
  '',
].join('\n')

fs.writeFileSync(OUT_HTML, html, 'utf8')
process.stdout.write(
  `Built ${OUT_HTML} (${Buffer.byteLength(html)} bytes; real engines: ${ENGINE_MODULES.join(', ')})\n`,
)
