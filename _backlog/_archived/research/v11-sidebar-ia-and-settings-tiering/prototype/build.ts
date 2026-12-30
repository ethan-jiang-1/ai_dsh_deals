/**
 * V11 Single-File Offline HTML Baseline Builder (Scheme A Refined + Minke Brand Wall).
 * - Extracts rich real sanitized demo data from `deals-workspace/生意管家/` via real `buildHomeSnapshot`
 *   (including real table row counts, doc categories, assumptions, unknowns, and archetype deal counts).
 * - Bundles real zero-dependency `packages/dsh-deals-butler/src/engine/quote-core.ts` BigInt math.
 * - Emits strict-CSP, zero-external-request `v11-ux-prototype.html` with zero private host paths.
 */
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { V11_CSS } from './styles.ts'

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

interface DemoFileEntry {
  readonly label: string
  readonly path: string
  readonly kind: 'table' | 'doc' | 'snapshot' | 'rule'
  readonly rows?: number
  readonly docType?: string
  readonly roleHint?: string
}

const TABLE_HINTS: Readonly<Record<string, string>> = {
  '目标': '季度签约目标底数',
  '商机表': '在途商机阶段与金额',
  '合同': '已签合同与签约日期',
  '回款计划': '应收账期与逾期监控',
  '报价单': '报价测算与毛利底线',
  '历史项目': '历史同类项目毛利对照',
  '互动态': '客户近期互动活跃度',
  '信号': '交付与续约风险信号',
}

function inferDocType(label: string): string {
  if (label.includes('邮件')) return '邮件'
  if (label.includes('电话')) return '电话'
  if (label.includes('纪要') || label.includes('交流') || label.includes('沟通')) return '纪要'
  return '文档'
}

function listDemoFiles(dataDir: string, rowMap: ReadonlyMap<string, number>): DemoFileEntry[] {
  const out: DemoFileEntry[] = []
  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) {
        if (entry.name.startsWith('.') || entry.name === '缓存' || entry.name === '定制叠加') continue
        walk(full)
        continue
      }
      if (/^(?:AGENTS|CLAUDE|README)\.md$/i.test(entry.name)) continue
      const rel = path.relative(dataDir, full).split(path.sep).join('/')
      const kind: DemoFileEntry['kind'] = rel.endsWith('.csv') || rel.endsWith('.xlsx')
        ? 'table'
        : rel.startsWith('快照/')
          ? 'snapshot'
          : entry.name === '规则.json'
            ? 'rule'
            : 'doc'
      const label = entry.name.replace(/\.(?:csv|md|json|xlsx)$/i, '')
      const rows = rowMap.get(rel)
      out.push({
        label,
        path: `生意管家/${rel}`,
        kind,
        ...(typeof rows === 'number' ? { rows } : {}),
        ...(kind === 'table' && TABLE_HINTS[label] ? { roleHint: TABLE_HINTS[label] } : {}),
        ...(kind === 'doc' ? { docType: inferDocType(label) } : {}),
      })
    }
  }
  walk(dataDir)
  return out.sort((a, b) => a.path.localeCompare(b.path))
}

const require = createRequire(import.meta.url)
const ts = require('typescript') as TsApi
const ROOT = import.meta.dirname
const REPO_ROOT = findRepoRoot(ROOT)
const DATA_DIR = path.join(REPO_ROOT, 'deals-workspace/生意管家')
const ENGINE_DIR = path.join(REPO_ROOT, 'packages/dsh-deals-butler/src/engine')
const GEN_DATA_FILE = path.join(ROOT, 'generated-data.ts')
const OUT_HTML = path.join(ROOT, 'v11-ux-prototype.html')

interface RawReadSource { readonly file?: string; readonly rows?: number }
interface RawSnapshot {
  asOf: string
  quarter: string
  overview: {
    figures: { targetCents: number; signedCents: number; gapCents: number }
    collections: { overdueCents: number }
    sources?: { read?: readonly RawReadSource[] }
    assumptions?: readonly string[]
    unknowns?: readonly { item?: string; reason?: string }[]
  }
  health: {
    sources?: { read?: readonly RawReadSource[] }
    assumptions?: readonly string[]
    unknowns?: readonly { item?: string; reason?: string }[]
  }
  dealBoard: {
    deals: Array<{
      id: string
      quoteId: string | null
      name: string
      stage: string
      tone: string
      archetypeId?: string
      amountCents: number | null
      quoteAmountCents: number | null
    }>
  }
  quotes: {
    sources?: { read?: readonly RawReadSource[] }
    assumptions?: readonly string[]
    unknowns?: readonly { item?: string; reason?: string }[]
    quotes: Array<{
      quoteId: string
      project: string
      customer: string
      floorMarginBps: number
      targetMarginBps: number
      inputs: Record<string, unknown>
    }>
  }
  archetypes: {
    blueprints: Array<{ id: string; code: string; slug: string; nameZh: string; summaryZh: string }>
  }
}

const { buildHomeSnapshot } = await import(pathToFileURL(path.join(ENGINE_DIR, 'home.ts')).href) as {
  buildHomeSnapshot: (dir: string, opts: { asOf: string }) => Promise<RawSnapshot>
}

const snapshot = await buildHomeSnapshot(DATA_DIR, { asOf: '2026-12-30' })
const rowMap = new Map<string, number>()
for (const group of [snapshot.overview.sources?.read, snapshot.health.sources?.read, snapshot.quotes.sources?.read]) {
  for (const src of group ?? []) {
    if (typeof src.file === 'string' && typeof src.rows === 'number') {
      rowMap.set(src.file.replaceAll('\\', '/'), src.rows)
    }
  }
}

const files = listDemoFiles(DATA_DIR, rowMap)
const primaryQuote = snapshot.quotes.quotes[0]
if (!primaryQuote) throw new Error('Expected at least one demo quote in deals-workspace/生意管家/')

const archetypeDealCounts: Record<string, number> = {}
for (const d of snapshot.dealBoard.deals) {
  const aid = d.archetypeId ?? 'fixed-delivery'
  archetypeDealCounts[aid] = (archetypeDealCounts[aid] ?? 0) + 1
}

const assumptions = [...new Set([
  ...(snapshot.overview.assumptions ?? []),
  ...(snapshot.health.assumptions ?? []),
  ...(snapshot.quotes.assumptions ?? []),
])].slice(0, 6)

const unknowns = [
  ...(snapshot.overview.unknowns ?? []),
  ...(snapshot.health.unknowns ?? []),
  ...(snapshot.quotes.unknowns ?? []),
].map((u) => ({ item: String(u.item ?? ''), reason: String(u.reason ?? '') })).filter((u) => u.item !== '').slice(0, 5)

const payload = {
  asOf: snapshot.asOf,
  quarter: snapshot.quarter,
  overview: {
    targetCents: snapshot.overview.figures.targetCents,
    signedCents: snapshot.overview.figures.signedCents,
    gapCents: snapshot.overview.figures.gapCents,
    overdueCents: snapshot.overview.collections.overdueCents,
  },
  fileCounts: {
    tables: files.filter((f) => f.kind === 'table').length,
    docs: files.filter((f) => f.kind === 'doc').length,
    snapshots: files.filter((f) => f.kind === 'snapshot').length,
    rules: files.filter((f) => f.kind === 'rule').length,
  },
  files,
  assumptions,
  unknowns,
  deals: snapshot.dealBoard.deals.map((d) => ({
    id: d.id,
    quoteId: d.quoteId,
    name: d.name,
    stage: d.stage,
    tone: d.tone,
    archetypeId: d.archetypeId ?? 'fixed-delivery',
    amountCents: d.amountCents,
    quoteAmountCents: d.quoteAmountCents,
  })),
  primaryQuote: {
    quoteId: primaryQuote.quoteId,
    project: primaryQuote.project,
    customer: primaryQuote.customer,
    floorMarginBps: primaryQuote.floorMarginBps,
    targetMarginBps: primaryQuote.targetMarginBps,
    inputs: primaryQuote.inputs,
  },
  archetypes: snapshot.archetypes.blueprints.map((b) => ({
    id: b.id,
    code: b.code,
    slug: b.slug,
    nameZh: b.nameZh,
    summaryZh: b.summaryZh,
    dealCount: archetypeDealCounts[b.id] ?? 0,
  })),
}

const genSource = `// GENERATED by build.ts — do not edit by hand.\nexport const V11_DATA = ${JSON.stringify(payload, null, 2)} as const;\n`
fs.writeFileSync(GEN_DATA_FILE, genSource, 'utf8')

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
    throw new Error(`${label} compile error: ${JSON.stringify(errors)}`)
  }
  return result.outputText
    .replace(/^"use strict";\s*Object\.defineProperty\(exports,\s*"__esModule",\s*\{\s*value:\s*true\s*\}\);\s*/m, '')
    .trim()
}

const orderedModules: Array<readonly [string, string]> = [
  ['./generated-data.ts', GEN_DATA_FILE],
]
const visitedEngine = new Set<string>()
function collectEngineModule(filePath: string): void {
  const key = `./${path.relative(ENGINE_DIR, filePath).split(path.sep).join('/')}`
  if (visitedEngine.has(key)) return
  visitedEngine.add(key)
  const js = transpileFile(filePath, key)
  for (const match of js.matchAll(/require\(["'](\.[^"']+)["']\)/g)) {
    const dep = path.resolve(path.dirname(filePath), match[1]!)
    if (dep.endsWith('.ts') && fs.existsSync(dep)) collectEngineModule(dep)
    else if (fs.existsSync(`${dep}.ts`)) collectEngineModule(`${dep}.ts`)
  }
  if (/require\(["']node:/.test(js)) {
    throw new Error(`Prototype bundle refuses Node built-in in ${key}`)
  }
  orderedModules.push([key, filePath])
}
collectEngineModule(path.join(ENGINE_DIR, 'quote-core.ts'))
orderedModules.push(['./logos.ts', path.join(ROOT, 'logos.ts')])
orderedModules.push(['./app.ts', path.join(ROOT, 'app.ts')])

const modInit = orderedModules.map(([key]) => `  ${JSON.stringify(key)}: { exports: {} },`).join('\n')
const modBodies = orderedModules
  .map(([key, file]) => `{ const exports = __mods[${JSON.stringify(key)}].exports; const require = __require; ${transpileFile(file, key)} }`)
  .join('\n')

const bundleJs = `'use strict';
const __mods = {
${modInit}
};
const __require = (id) => {
  const norm = id.startsWith('./') ? (id.endsWith('.ts') ? id : id + '.ts') : './' + id;
  if (Object.prototype.hasOwnProperty.call(__mods, norm)) return __mods[norm].exports;
  throw new Error('Unknown module in V11 bundle: ' + id);
};
${modBodies}
__mods['./app.ts'].exports.mountV11Prototype(document.getElementById('root'));
`

if (/(?:[A-Za-z]:[\\/]Users[\\/]|\/(?:Users|home)\/)(?!(?:boss|user|example|Shared)(?:[\\/]|$))/.test(bundleJs)) {
  throw new Error('Refusing to emit HTML: detected private host path!')
}

const csp = "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:"
const html = [
  '<!doctype html>',
  '<html lang="zh-CN">',
  '<head>',
  '<meta charset="utf-8">',
  '<meta name="viewport" content="width=device-width,initial-scale=1">',
  `<meta http-equiv="Content-Security-Policy" content="${csp}">`,
  '<title>Minke 生意管家 V11 · 方案 A 深度精修原型</title>',
  `<style>${V11_CSS}</style>`,
  '</head>',
  '<body data-ds-dark-theme><div id="root"></div>',
  `<script>${bundleJs.replace(/<\/script/gi, '<\\/script')}</script>`,
  '</body></html>',
  '',
].join('\n')

fs.writeFileSync(OUT_HTML, html, 'utf8')
console.log(`build-v11: wrote ${path.basename(OUT_HTML)} (${Buffer.byteLength(html)} bytes; ${payload.deals.length} deals, ${payload.files.length} files, ${payload.archetypes.length} archetypes, ${payload.assumptions.length} assumptions)`)
