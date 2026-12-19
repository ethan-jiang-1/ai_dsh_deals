/**
 * 单文件离线构建器：
 * 1. 先运行 extract-snapshot.ts 从真实仓库引擎重新提取快照与全部证据原件；
 * 2. 使用 TypeScript strict transpile 打包生成 prototype-v2/boss-harness-v2.html。
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { extractSnapshotFile } from './extract-snapshot.ts'
import { V2_CSS } from './styles.ts'

interface TsApi {
  ScriptTarget: { ES2022: number }
  ModuleKind: { CommonJS: number }
  DiagnosticCategory: { Error: number }
  transpileModule(
    source: string,
    options: Record<string, unknown>,
  ): { outputText: string; diagnostics?: { category: number; messageText: unknown }[] }
}

const require = createRequire(import.meta.url)
const ts = require('typescript') as TsApi
const ROOT = import.meta.dirname
const OUT_HTML = path.join(ROOT, 'boss-harness-v2.html')

const extracted = await extractSnapshotFile()

function transpile(id: string): string {
  const source = fs.readFileSync(path.join(ROOT, `${id}.ts`), 'utf8')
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
    throw new Error(`${id}.ts 编译失败：${JSON.stringify(errors)}`)
  }
  return result.outputText
    .replace(/^"use strict";\s*Object\.defineProperty\(exports,\s*"__esModule",\s*\{\s*value:\s*true\s*\}\);\s*/m, '')
    .trim()
}

const bundleJs = `'use strict';
const __mods = {
  './generated-data.ts': { exports: {} },
  './quote-engine.ts': { exports: {} },
  './cross-links.ts': { exports: {} },
  './extensibility.ts': { exports: {} },
  './app.ts': { exports: {} },
};
const __require = (id) => {
  const key = id.endsWith('.ts') ? id : id + '.ts';
  if (!__mods[key]) throw new Error('Unknown module: ' + id);
  return __mods[key].exports;
};
{ const exports = __mods['./generated-data.ts'].exports; const require = __require; ${transpile('generated-data')} }
{ const exports = __mods['./quote-engine.ts'].exports; const require = __require; ${transpile('quote-engine')} }
{ const exports = __mods['./cross-links.ts'].exports; const require = __require; ${transpile('cross-links')} }
{ const exports = __mods['./extensibility.ts'].exports; const require = __require; ${transpile('extensibility')} }
{ const exports = __mods['./app.ts'].exports; const require = __require; ${transpile('app')} }
__mods['./app.ts'].exports.mountBossHarnessV2(document.getElementById('root'));
`

const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:"
const html = [
  '<!doctype html>',
  '<html lang="zh-CN" data-theme="light">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">',
  `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
  '<title>生意管家 · 第二版定制化 Harness 研究原型</title>',
  `<style>${V2_CSS}</style>`,
  '</head>',
  '<body><div id="root"></div>',
  `<script>${bundleJs.replace(/<\/script/gi, '<\\/script')}</script>`,
  '</body></html>',
  '',
].join('\n')

fs.writeFileSync(OUT_HTML, html, 'utf8')
process.stdout.write(
  `Built ${OUT_HTML} (${Buffer.byteLength(html)} bytes; ${extracted.evidenceCount} verified originals embedded)\n`,
)
