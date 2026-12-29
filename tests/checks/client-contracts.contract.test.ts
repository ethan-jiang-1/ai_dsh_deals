import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { CLIENT_CONTRACT_RULE_IDS, verifyClientContracts } from '../../checks/rules/client-contracts.ts'

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '../..')

function writeFixture(root: string, files: Readonly<Record<string, string>>): void {
  for (const [rel, body] of Object.entries(files)) {
    const abs = join(root, rel)
    mkdirSync(dirname(abs), { recursive: true })
    writeFileSync(abs, body, 'utf8')
  }
}

function makeCleanFixture(): string {
  const dir = mkdtempSync(join(tmpdir(), 'deals-client-contracts-'))
  writeFixture(dir, {
    'packages/dsh-deals-butler/src/client/styles.ts': [
      'export const SHELL_CSS = `',
      'body { --dbt-ink: #111; }',
      'body[data-ds-dark-theme] .dbt-ok { color: #fff; }',
      '.dbt-ok { display: block; }',
      '`',
      'export const CSS = SHELL_CSS',
    ].join('\n'),
    'packages/dsh-deals-butler/src/client/interaction-primitives.ts': [
      'export async function copyTextWithFeedback(t: string) { await navigator.clipboard.writeText(t) }',
      'export function isImeEnter(ev: { key?: string; isComposing?: boolean }) { return ev.key === "Enter" && !ev.isComposing }',
    ].join('\n'),
    'packages/dsh-deals-butler/src/client/view.ts': [
      'import { isImeEnter, copyTextWithFeedback } from "./interaction-primitives.ts"',
      'export function View(ctx: { sidebarRight?: { isExpanded?: () => boolean } }, shellMode: string) {',
      '  const ok = ctx.sidebarRight?.isExpanded?.()',
      '  const el = { className: "dbt-ok", onKeyDown: (ev: { key?: string; isComposing?: boolean }) => { if (isImeEnter(ev)) void copyTextWithFeedback("x") } }',
      '  if (shellMode === "standalone") { document.title = "Deals" }',
      '  return { ok, el }',
      '}',
      'export function mountBrand(store: unknown, ctx: { slots?: { register?: (opts: unknown) => void } }) {',
      '  return createStandaloneSlotController(store, () => ctx.slots?.register?.({ name: "sidebar.brand.mark" }))',
      '}',
      'function createStandaloneSlotController(_s: unknown, fn: () => unknown) { return fn() }',
    ].join('\n'),
    'tests/client/sample.test.ts': [
      'export const sample = { isExpanded: () => false, check: (s: string) => s.includes(\'[data-theme="dark"]\') }',
    ].join('\n'),
    'probes/browser/sample.ts': [
      'export const sel = "body[data-ds-dark-theme]"',
    ].join('\n'),
  })
  return dir
}

test('client-contracts exposes all 11 rule IDs and passes on clean synthetic repo', () => {
  assert.deepEqual([...CLIENT_CONTRACT_RULE_IDS], [
    'no-phantom-dsh-client-api',
    'no-fake-dark-theme-selector',
    'no-root-dbt-token-freeze',
    'no-undefined-dbt-class',
    'no-raw-clipboard-write',
    'no-unguarded-enter-submit',
    'no-unscoped-standalone-brand',
    'no-client-chinese-reverse-translator',
    'no-conditional-hook-call',
    'no-unknown-icon-name',
    'no-unlabeled-icon-button',
  ])
  const dir = makeCleanFixture()
  try {
    const res = verifyClientContracts(dir)
    assert.deepEqual(res.problems, [])
    assert.ok(res.scanned >= 4)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('client-contracts catches each of the 11 contract violations cleanly', () => {
  const cases: ReadonlyArray<{ readonly ruleId: string; readonly files: Readonly<Record<string, string>> }> = [
    {
      ruleId: 'no-phantom-dsh-client-api',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export const f = (sr: { setExpanded: (v: boolean) => void; expanded: boolean }) => { sr.setExpanded(true); return sr.expanded }',
      },
    },
    {
      ruleId: 'no-fake-dark-theme-selector',
      files: {
        'probes/browser/bad.ts': 'export const run = (d: Document) => d.documentElement.setAttribute("data-theme", "dark")',
      },
    },
    {
      ruleId: 'no-root-dbt-token-freeze',
      files: {
        'packages/dsh-deals-butler/src/client/styles.ts': 'export const SHELL_CSS = ":root { --dbt-ink: #000; }"',
      },
    },
    {
      ruleId: 'no-undefined-dbt-class',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export const p = { className: "dbt-missing-ghost-class" }',
      },
    },
    {
      ruleId: 'no-raw-clipboard-write',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export const c = () => navigator.clipboard.writeText("x")',
      },
    },
    {
      ruleId: 'no-unguarded-enter-submit',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export const p = { onKeyDown: (ev: { key: string }) => { if (ev.key === "Enter") return 1; return 0 } }',
      },
    },
    {
      ruleId: 'no-unscoped-standalone-brand',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export const b = (ctx: { slots?: { register?: (o: unknown) => void } }) => ctx.slots?.register?.({ name: "sidebar.brand.mark" })',
      },
    },
    {
      ruleId: 'no-client-chinese-reverse-translator',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export const isReject = (v: string) => RegExp("不能接").test(v)',
      },
    },
    {
      ruleId: 'no-conditional-hook-call',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export const View = (flag: boolean, a: () => number, b: () => number) => flag ? useAlpha(a) : useBeta(b)\nfunction useAlpha(fn: () => number) { return fn() }\nfunction useBeta(fn: () => number) { return fn() }',
      },
    },
    {
      ruleId: 'no-conditional-hook-call',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export const View = (ready: boolean) => { if (!ready) return null; return useState(0) }\nfunction useState(n: number) { return n }',
      },
    },
    {
      ruleId: 'no-conditional-hook-call',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export const View = (React: { useRef?: (v: number) => number }) => React.useRef ? 0 : React.useRef(1)',
      },
    },
    {
      ruleId: 'no-conditional-hook-call',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export const View = (hooks: { useFoo: () => number }, ok: boolean) => { try { return ok ? 1 : hooks.useFoo() } catch { return 0 } }',
      },
    },
    {
      ruleId: 'no-unknown-icon-name',
      files: {
        'packages/dsh-deals-butler/src/client/helpers.ts': 'export function Icon(_p: { name: string }) { const paths = { check: [] }; return paths }',
        'packages/dsh-deals-butler/src/client/bad.ts': 'export const View = (h: (...a: unknown[]) => unknown, Icon: unknown) => h(Icon, { name: "missing-icon" })',
      },
    },
    {
      ruleId: 'no-unlabeled-icon-button',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export const View = (h: (...a: unknown[]) => unknown, Icon: unknown) => h("button", { type: "button" }, h(Icon, { name: "x" }))',
      },
    },
  ]
  for (const tc of cases) {
    const dir = makeCleanFixture()
    try {
      writeFixture(dir, tc.files)
      const res = verifyClientContracts(dir)
      assert.ok(
        res.problems.some((p) => p.includes(`[${tc.ruleId}]`)),
        `expected violation [${tc.ruleId}], got: ${JSON.stringify(res.problems)}`,
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }
  const positiveDir = makeCleanFixture()
  try {
    writeFixture(positiveDir, {
      'packages/dsh-deals-butler/src/client/ok.ts': [
        'export const Safe = (React: { useRef?: (v: null) => null }) => {',
        "  const ref = typeof React.useRef === 'function' ? React.useRef(null) : null",
        '  const Child = () => useLocal(ref)',
        '  return Child',
        '}',
        'function useLocal(v: null) { return v }',
      ].join('\n'),
    })
    assert.deepEqual(verifyClientContracts(positiveDir).problems, [])
  } finally {
    rmSync(positiveDir, { recursive: true, force: true })
  }
})

test('client-contracts catches P2 #5-#8 & Nit #19 bypasses without sibling-function false positives', () => {
  const mustCatch: ReadonlyArray<{ readonly label: string; readonly ruleId: string; readonly files: Readonly<Record<string, string>> }> = [
    {
      label: 'selectPanel inside boot apply slots.inject callback (P2 #5)',
      ruleId: 'no-unscoped-standalone-brand',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export function apply(ctx: any) { ctx.slots.inject("main", () => { ctx.layout.selectPanel("deals") }) }',
      },
    },
    {
      label: 'conversation.input.permission unguarded (P2 #5)',
      ruleId: 'no-unscoped-standalone-brand',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export function mount(slots: any) { slots.register({ name: "conversation.input.permission" }, () => null) }',
      },
    },
    {
      label: 'compound shellMode !== standalone && cond early return does NOT guard (P2 #5)',
      ruleId: 'no-unscoped-standalone-brand',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export function mount(shellMode: string, ready: boolean, ctx: any) { if (ready && shellMode !== "standalone") return; ctx.slots.register({ name: "conversation.view" }, () => null) }',
      },
    },
    {
      label: 'second unguarded Enter branch in same function as guarded Enter (P2 #6)',
      ruleId: 'no-unguarded-enter-submit',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': [
          'export function onKeyDown(ev: any, mode: string) {',
          '  if (mode === "a") { if (ev.key === "Enter" && !ev.isComposing) submit() }',
          '  if (mode === "b") { if (ev.key === "Enter") submit() }',
          '}',
          'function submit() {}',
        ].join('\n'),
      },
    },
    {
      label: 'switch(ev.key) case Enter without IME guard (P2 #6)',
      ruleId: 'no-unguarded-enter-submit',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export function onKeyDown(ev: any) { switch (ev.key) { case "Enter": return 1; default: return 0 } }',
      },
    },
    {
      label: 'root --dbt-* freeze in non-styles client file with CSS nesting (P2 #7)',
      ruleId: 'no-root-dbt-token-freeze',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export const EXTRA = ":root { --dbt-ink: #000; & .x { color: red; } }"',
      },
    },
    {
      label: 'destructured expanded from sidebarRight & aliased openResource opts (P2 #8)',
      ruleId: 'no-phantom-dsh-client-api',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export function f(ctx: any) { const col = ctx.get("sidebarRight"); const { expanded } = col; const opts = { preferNewPane: true, destination: "sidebar" }; col.openResource("x", opts); return expanded }',
      },
    },
    {
      label: 'filter(Boolean).join className with undefined dbt-* class (Nit #19)',
      ruleId: 'no-undefined-dbt-class',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export const el = { className: ["dbt-ok", true && "dbt-ghost-filtered"].filter(Boolean).join(" ") }',
      },
    },
    {
      label: 'bracket & destructured clipboard writeText (Nit #19)',
      ruleId: 'no-raw-clipboard-write',
      files: {
        'packages/dsh-deals-butler/src/client/bad.ts': 'export const f = () => { const { writeText } = navigator.clipboard; return navigator.clipboard["writeText"]("x") || writeText("y") }',
      },
    },
  ]
  for (const tc of mustCatch) {
    const dir = makeCleanFixture()
    try {
      writeFixture(dir, tc.files)
      const res = verifyClientContracts(dir)
      assert.ok(
        res.problems.some((p) => p.includes(`[${tc.ruleId}]`)),
        `${tc.label}: expected [${tc.ruleId}], got: ${JSON.stringify(res.problems)}`,
      )
    } finally {
      rmSync(dir, { recursive: true, force: true })
    }
  }

  // Sibling functions must NOT leak initDefaultResultVars across scope (P2 #8).
  const cleanScopeDir = makeCleanFixture()
  try {
    writeFixture(cleanScopeDir, {
      'packages/dsh-deals-butler/src/client/scoped.ts': [
        'export async function a(workspaces: any) { const res = await workspaces.initializeDefault(); return res }',
        'export function b(other: { value: string }) { const res = other; return res.value }',
      ].join('\n'),
    })
    const res = verifyClientContracts(cleanScopeDir)
    assert.deepEqual(res.problems, [], `sibling scope leaked initDefaultResultVars: ${JSON.stringify(res.problems)}`)
  } finally {
    rmSync(cleanScopeDir, { recursive: true, force: true })
  }
})

test('client-contracts passes on real repository', () => {
  const res = verifyClientContracts(REPO_ROOT)
  assert.deepEqual(res.problems, [])
})
