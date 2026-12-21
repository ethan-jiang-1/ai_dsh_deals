/**
 * 单文件离线构建器（连接器接入与混合账本原型）：
 * 1. 复用 V4 的真实提取数据 `generated-data.ts`（缺失时自动调用其提取器）；
 * 2. 直接编译仓库真实 zero-dep `risks.ts`、`quote-core.ts`、`guard-policy.ts`，严禁影子算术与影子防线；
 * 3. 输出严格 CSP 单文件 HTML: prototype/hybrid-connectors-prototype.html。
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
const V4_PROTO_DIR = path.resolve(ROOT, '../../../_archived/research/executive-shell-and-workbench-ux/prototype')
const GENERATED_DATA_FILE = path.join(V4_PROTO_DIR, 'generated-data.ts')
const OUT_HTML = path.join(ROOT, 'hybrid-connectors-prototype.html')

if (!fs.existsSync(GENERATED_DATA_FILE)) {
  const mod = await import(path.join(V4_PROTO_DIR, 'extract-snapshot.ts')) as { extractSnapshotFile(): Promise<unknown> }
  await mod.extractSnapshotFile()
}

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
  './guard-policy.ts': { exports: {} },
  './connector-model.ts': { exports: {} },
  './app.ts': { exports: {} },
};
const __require = (id) => {
  if (id.includes('generated-data')) return __mods['./generated-data.ts'].exports;
  if (id.includes('quote-core')) return __mods['./quote-core.ts'].exports;
  if (id.includes('guard-policy')) return __mods['./guard-policy.ts'].exports;
  if (id.includes('risks')) return __mods['./risks.ts'].exports;
  const key = id.endsWith('.ts') ? id : id + '.ts';
  if (!__mods[key]) throw new Error('Unknown module: ' + id);
  return __mods[key].exports;
};
{ const exports = __mods['./generated-data.ts'].exports; const require = __require; ${transpileFile(GENERATED_DATA_FILE, 'generated-data.ts')} }
{ const exports = __mods['./risks.ts'].exports; const require = __require; ${transpileFile(path.join(ENGINE_DIR, 'risks.ts'), 'risks.ts')} }
{ const exports = __mods['./quote-core.ts'].exports; const require = __require; ${transpileFile(path.join(ENGINE_DIR, 'quote-core.ts'), 'quote-core.ts')} }
{ const exports = __mods['./guard-policy.ts'].exports; const require = __require; ${transpileFile(path.join(ENGINE_DIR, 'guard-policy.ts'), 'guard-policy.ts')} }
{ const exports = __mods['./connector-model.ts'].exports; const require = __require; ${transpileFile(path.join(ROOT, 'connector-model.ts'), 'connector-model.ts')} }
{ const exports = __mods['./app.ts'].exports; const require = __require; ${transpileFile(path.join(ROOT, 'app.ts'), 'app.ts')} }
__mods['./app.ts'].exports.mountHybridConnectorsPrototype(document.getElementById('root'));
`

const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:"
const html = [
  '<!doctype html>',
  '<html lang="zh-CN" data-theme="dark">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">',
  `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
  '<title>生意管家 · 连接器接入与混合账本原型</title>',
  `<style>${PROTO_CSS}</style>`,
  '</head>',
  '<body><div id="root"></div>',
  `<script>${bundleJs.replace(/<\/script/gi, '<\\/script')}</script>`,
  '</body></html>',
  '',
].join('\n')

fs.writeFileSync(OUT_HTML, html, 'utf8')
process.stdout.write(
  `Built ${OUT_HTML} (${Buffer.byteLength(html)} bytes; real guard-policy.ts + quote-core.ts + risks.ts + snapshot embedded)\n`,
)
