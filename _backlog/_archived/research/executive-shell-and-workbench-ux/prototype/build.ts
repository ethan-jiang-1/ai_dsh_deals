/**
 * 单文件离线构建器（V4 四区协同老板指挥舱）：
 * 1. 先运行 extract-snapshot.ts 从真实仓库引擎提取快照、56 份已验证原件与 23 个真实文件；
 * 2. 直接编译仓库真实 zero-dep `quote-core.ts`、`risks.ts`、`rules-core.ts` 与原型 TS 模块，严禁影子算术；
 * 3. 输出严格 CSP 单文件 HTML: prototype/executive-cockpit-v4.html（默认暗色呼应实机截图）。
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
const OUT_HTML = path.join(ROOT, 'executive-cockpit-v4.html')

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
  './cockpit-model.ts': { exports: {} },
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
{ const exports = __mods['./cockpit-model.ts'].exports; const require = __require; ${transpileFile(path.join(ROOT, 'cockpit-model.ts'), 'cockpit-model.ts')} }
{ const exports = __mods['./app.ts'].exports; const require = __require; ${transpileFile(path.join(ROOT, 'app.ts'), 'app.ts')} }
__mods['./app.ts'].exports.mountExecutiveCockpitPrototype(document.getElementById('root'));
`

const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:"
const html = [
  '<!doctype html>',
  '<html lang="zh-CN" data-theme="dark">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">',
  `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
  '<title>生意管家 V4 · 四区协同老板指挥舱原型</title>',
  `<style>${PROTO_CSS}</style>`,
  '</head>',
  '<body><div id="root"></div>',
  `<script>${bundleJs.replace(/<\/script/gi, '<\\/script')}</script>`,
  '</body></html>',
  '',
].join('\n')

fs.writeFileSync(OUT_HTML, html, 'utf8')
process.stdout.write(
  `Built ${OUT_HTML} (${Buffer.byteLength(html)} bytes; ${extracted.evidenceCount} verified originals & ${extracted.fileCount} files embedded)\n`,
)
