/**
 * V7 Single-File Offline HTML Baseline Builder:
 * 1. Extracts REAL packaged blueprints, v2 workflows, role cards, benchmark deals,
 *    and workspace originals into `generated-data.ts`.
 * 2. Compiles 7 REAL zero-dependency production engine modules directly from
 *    `packages/dsh-deals-butler/src/engine/` plus V7 prototype modules into a
 *    strict-CSP, zero-external-request HTML file: `prototype/workflow-audit-desk-v7.html`.
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { extractV7Data } from './extract-data.ts'
import { V7_CSS } from './styles.ts'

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
const OUT_HTML = path.join(ROOT, 'workflow-audit-desk-v7.html')

const summary = extractV7Data()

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
    const msg = errors.map((d) => (typeof d.messageText === 'string' ? d.messageText : JSON.stringify(d.messageText))).join('; ')
    throw new Error(`${label} 编译失败：${msg}`)
  }
  return result.outputText
    .replace(/^"use strict";\s*Object\.defineProperty\(exports,\s*"__esModule",\s*\{\s*value:\s*true\s*\}\);\s*/m, '')
    .trim()
}

const orderedModules: ReadonlyArray<readonly [string, string]> = [
  ['./generated-data.ts', path.join(ROOT, 'generated-data.ts')],
  ['./risks.ts', path.join(ENGINE_DIR, 'risks.ts')],
  ['./rules-core.ts', path.join(ENGINE_DIR, 'rules-core.ts')],
  ['./quote-core.ts', path.join(ENGINE_DIR, 'quote-core.ts')],
  ['./deal-finance-core.ts', path.join(ENGINE_DIR, 'deal-finance-core.ts')],
  ['./deal-economics-core.ts', path.join(ENGINE_DIR, 'deal-economics-core.ts')],
  ['./declarative-eval.ts', path.join(ENGINE_DIR, 'declarative-eval.ts')],
  ['./workflow-gate-core.ts', path.join(ENGINE_DIR, 'workflow-gate-core.ts')],
  ['./scenarios.ts', path.join(ROOT, 'scenarios.ts')],
  ['./app.ts', path.join(ROOT, 'app.ts')],
]

const modInit = orderedModules.map(([key]) => `  '${key}': { exports: {} },`).join('\n')
const modBodies = orderedModules
  .map(([key, file]) => `{ const exports = __mods['${key}'].exports; const require = __require; ${transpileFile(file, key)} }`)
  .join('\n')

const bundleJs = `'use strict';
const __mods = {
${modInit}
};
const __require = (id) => {
  if (id.includes('generated-data')) return __mods['./generated-data.ts'].exports;
  if (id.includes('risks')) return __mods['./risks.ts'].exports;
  if (id.includes('rules-core')) return __mods['./rules-core.ts'].exports;
  if (id.includes('quote-core')) return __mods['./quote-core.ts'].exports;
  if (id.includes('deal-finance-core')) return __mods['./deal-finance-core.ts'].exports;
  if (id.includes('deal-economics-core')) return __mods['./deal-economics-core.ts'].exports;
  if (id.includes('declarative-eval')) return __mods['./declarative-eval.ts'].exports;
  if (id.includes('workflow-gate-core')) return __mods['./workflow-gate-core.ts'].exports;
  if (id.includes('scenarios')) return __mods['./scenarios.ts'].exports;
  if (id.includes('app')) return __mods['./app.ts'].exports;
  throw new Error('Unknown module in V7 bundle: ' + id);
};
${modBodies}
__mods['./app.ts'].exports.mountWorkflowAuditDeskV7(document.getElementById('root'));
`

const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:"
const html = [
  '<!doctype html>',
  '<html lang="zh-CN" data-theme="light">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">',
  `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
  '<title>生意管家 V7 · 联审严密感与会签体验 HTML 底站</title>',
  `<style>${V7_CSS}</style>`,
  '</head>',
  '<body><div id="root"></div>',
  `<script>${bundleJs.replace(/<\/script/gi, '<\\/script')}</script>`,
  '</body></html>',
  '',
].join('\n')

fs.writeFileSync(OUT_HTML, html, 'utf8')
process.stdout.write(
  `Built ${OUT_HTML} (${Buffer.byteLength(html)} bytes; ${summary.blueprintCount} blueprints, ${summary.v1WorkflowCount} v1 + ${summary.v2WorkflowCount} v2 workflows, ${summary.roleCardCount} role cards, ${summary.exampleDealCount} benchmark deals, ${summary.workspaceDocCount} real workspace docs, 7 production engines)\n`,
)
