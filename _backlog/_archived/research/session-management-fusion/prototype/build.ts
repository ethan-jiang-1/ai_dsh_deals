/**
 * 单文件离线构建器：
 * 1. 先运行 extract-snapshot.ts 从真实仓库引擎提取快照与 56 份已验证原件；
 * 2. 直接编译仓库真实 zero-dep `quote-core.ts` 与本原型 TS 模块，严禁影子算术；
 * 3. 输出严格 CSP 单文件 HTML: prototype/session-fusion-prototype.html。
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

const require = createRequire(import.meta.url)
const ts = require('typescript') as TsApi
const ROOT = import.meta.dirname
const REPO_ROOT = path.resolve(ROOT, '../../../..')
const QUOTE_CORE_PATH = path.join(REPO_ROOT, 'packages/dsh-deals-butler/src/engine/quote-core.ts')
const OUT_HTML = path.join(ROOT, 'session-fusion-prototype.html')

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
  './quote-core.ts': { exports: {} },
  './sessions-model.ts': { exports: {} },
  './app.ts': { exports: {} },
};
const __require = (id) => {
  if (id.includes('quote-core')) return __mods['./quote-core.ts'].exports;
  const key = id.endsWith('.ts') ? id : id + '.ts';
  if (!__mods[key]) throw new Error('Unknown module: ' + id);
  return __mods[key].exports;
};
{ const exports = __mods['./generated-data.ts'].exports; const require = __require; ${transpileFile(path.join(ROOT, 'generated-data.ts'), 'generated-data.ts')} }
{ const exports = __mods['./quote-core.ts'].exports; const require = __require; ${transpileFile(QUOTE_CORE_PATH, 'quote-core.ts')} }
{ const exports = __mods['./sessions-model.ts'].exports; const require = __require; ${transpileFile(path.join(ROOT, 'sessions-model.ts'), 'sessions-model.ts')} }
{ const exports = __mods['./app.ts'].exports; const require = __require; ${transpileFile(path.join(ROOT, 'app.ts'), 'app.ts')} }
__mods['./app.ts'].exports.mountSessionFusionPrototype(document.getElementById('root'));
`

const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:"
const html = [
  '<!doctype html>',
  '<html lang="zh-CN" data-theme="light">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">',
  `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
  '<title>生意管家 · 新会话融合与突破性会话管理原型</title>',
  `<style>${PROTO_CSS}</style>`,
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
