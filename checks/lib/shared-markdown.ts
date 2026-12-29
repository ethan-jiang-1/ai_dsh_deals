/**
 * Shared CommonMark fenced code block state machine for `checks/`.
 * Supports both backtick (```) and tilde (~~~) fences with >= opening length,
 * up to 3 leading spaces, and refuses to treat single-line inline backtick
 * spans (e.g. ```inline```) as opening fences.
 */

export function linesOutsideFences(text: string): string[] {
  let fenceChar = ''
  let fenceLen = 0
  return String(text).replace(/\r\n?/g, '\n').split('\n').filter((line) => {
    const trimmed = line.replace(/^ {0,3}/, '')
    if (fenceChar === '') {
      const open = /^(`{3,}|~{3,})/.exec(trimmed)
      if (open) {
        const char = open[1][0]
        const len = open[1].length
        // Per CommonMark, info strings of backtick fences cannot contain backticks.
        if (char === '`' && trimmed.slice(len).includes('`')) {
          return true
        }
        fenceChar = char
        fenceLen = len
        return false
      }
      return true
    }
    const close = /^(`{3,}|~{3,})[ \t]*$/.exec(trimmed)
    if (close && close[1][0] === fenceChar && close[1].length >= fenceLen) {
      fenceChar = ''
      fenceLen = 0
    }
    return false
  })
}

export function stripFencedCode(text: string): string {
  return linesOutsideFences(text).join('\n')
}

// Closed set of pre-reorg flat paths that moved into checks/{lib,rules},
// probes/{dsh,browser,behavior-eval,bundles,shared}, and
// tools/{harness,build,test,deals,governance} (2026-12-26). Only immutable
// `_backlog/_archived/` prose may retain these historical destinations.
export const ARCHIVED_MOVED_PATHS: ReadonlySet<string> = new Set([
  'checks/agent-notes.ts',
  'checks/backlog.ts',
  'checks/contract-map.ts',
  'checks/module-specifiers.ts',
  'probes/behavior-eval-archetype-comparison.ts',
  'probes/connector-live-e2e.ts',
  'probes/dist-smoke.ts',
  'probes/dsh-contract-smoke.ts',
  'probes/firefox-link-access.ts',
  'probes/harness-smoke.ts',
  'probes/ledger-quick-refresh.ts',
  'probes/overlay-dump-smoke.ts',
  'probes/page-inspect.ts',
  'probes/page-runtime-guard.ts',
  'probes/page-smoke.ts',
  'probes/page-states.ts',
  'probes/page-welcome.ts',
  'probes/schedule-smoke.ts',
  'probes/v2-page-e2e.ts',
  'tools/build-dist.ts',
  'tools/build-plugin.ts',
  'tools/default-model-inherit.ts',
  'tools/dist-readme.template',
  'tools/export-overlay.ts',
  'tools/harness-inherit-policy.ts',
  'tools/harness.patch.yml',
  'tools/harness.ts',
  'tools/metrics.ts',
  'packages/dsh-deals-butler/src/tools/analyze-schema.ts',
  // Retired Wave 2 ratchet baseline (2026-12-28)
  'checks/rules/code-invariants-ratchet.json',
  // Consolidated Wave 2 _backlog/methods/ protocols (2026-12-28)
  '_backlog/methods/class-level-guards.md',
  '_backlog/methods/judgment-design.md',
  '_backlog/methods/requirements-probes.md',
  '_backlog/methods/requirements-synthesis.md',
  '_backlog/methods/retro.md',
  '_backlog/methods/validation-evidence.md',
  '_backlog/methods/validation-judgment.md',
  // Consolidated Wave 3 deep-module monoliths (2026-12-28)
  'packages/dsh-deals-butler/src/engine/declarative-eval.ts',
  'packages/dsh-deals-butler/src/engine/blueprint-loader.ts',
  'packages/dsh-deals-butler/src/engine/workflow-gate-core.ts',
  'packages/dsh-deals-butler/src/engine/workflow-contract.ts',
  'packages/dsh-deals-butler/src/tools/workflow-runner.ts',
  // Consolidated Wave 4 ledger deep-module monoliths (2026-12-28)
  'packages/dsh-deals-butler/src/engine/data.ts',
  'packages/dsh-deals-butler/src/engine/records.ts',
  'packages/dsh-deals-butler/src/engine/evidence.ts',
  'packages/dsh-deals-butler/src/engine/ledger-signature.ts',
  // Consolidated Wave 1A duplicate domain re-export facades (2026-12-29)
  'packages/dsh-deals-butler/src/engine/workflow/index.ts',
  'packages/dsh-deals-butler/src/engine/policy/evaluator.ts',
  'packages/dsh-deals-butler/src/engine/policy/effective.ts',
  'packages/dsh-deals-butler/src/engine/ledger/index.ts',
  // Consolidated Wave 1B single-source evidence hook (2026-12-29)
  'packages/dsh-deals-butler/src/client/evidence-load.ts',
])

// Redirect map from retired pre-v4 / batch-named test filenames to their live
// domain-named successors (Wave 2, 2026-12-28). Archived bug cards keep
// immutable history and resolve through this map instead of being rewritten.
export const CONSOLIDATED_GUARD_REDIRECTS: Readonly<Record<string, string>> = Object.freeze({
  'tests/checks/agent-notes.test.ts': 'tests/checks/agent-notes.contract.test.ts',
  'tests/checks/backlog.test.ts': 'tests/checks/backlog.contract.test.ts',
  'tests/checks/development-charter.test.ts': 'tests/checks/development-charter.contract.test.ts',
  'tests/checks/hygiene.test.ts': 'tests/checks/hygiene.contract.test.ts',
  'tests/checks/module-specifiers.test.ts': 'tests/checks/module-specifiers.contract.test.ts',
  'tests/checks/weekly-rhythm.test.ts': 'tests/checks/weekly-rhythm.contract.test.ts',
  'tests/checks/bugfix.contract.test.ts': 'tests/checks/backlog-and-gate-regressions.contract.test.ts',
  'tests/checks/hunt-doc-fixes.contract.test.ts': 'tests/checks/doc-and-link-regressions.contract.test.ts',
  'tests/checks/gate-hardening.contract.test.ts': 'tests/checks/gate-invariants.contract.test.ts',
  'tests/client/client-module.test.ts': 'tests/client/client-module.client.test.ts',
  'tests/client/view-render.test.ts': 'tests/client/view-render.client.test.ts',
  'tests/client/bugfix.client.test.ts': 'tests/client/panel-and-drawer-regressions.client.test.ts',
  'tests/client/hunt-client-fixes.client.test.ts': 'tests/client/view-render.client.test.ts',
  'tests/client/phase2-dsh-native.client.test.ts': 'tests/client/companion-and-command-ui.client.test.ts',
  'tests/client/v2-brief-sandbox.client.test.ts': 'tests/client/boss-brief-and-sandbox.client.test.ts',
  'tests/client/v2-session-toolview.client.test.ts': 'tests/client/session-toolview-and-bridge.client.test.ts',
  'tests/client/v2-seven-gaps-ui.client.test.ts': 'tests/client/sandbox-theme-and-gaps.client.test.ts',
  'tests/client/wave2-configbay-and-command.client.test.ts': 'tests/client/configbay-and-command-state.client.test.ts',
  'tests/client/wave2-session-desk-and-dock.client.test.ts': 'tests/client/session-desk-and-dock-state.client.test.ts',
  'tests/client/wave2-studio-lineage-drawer.client.test.ts': 'tests/client/studio-lineage-drawer-state.client.test.ts',
  'tests/client/wave2-v8-modal-and-board.client.test.ts': 'tests/client/deal-board-modal-state.client.test.ts',
  'tests/client/e2e-hunt-known-bugs.client.test.ts': 'tests/client/view-render.client.test.ts',
  'tests/client/w4-client-contract-hardening.client.test.ts': 'tests/client/en-locale-and-a11y-contracts.client.test.ts',
  // Consolidated Wave 1B client test replacements (2026-12-29)
  'tests/client/ask-draft-lifecycle.client.test.ts': 'tests/client/session-store.client.test.ts',
  'tests/client/focus-anchor-session-isolation.client.test.ts': 'tests/client/session-store.client.test.ts',
  'tests/client/session-state-guards.client.test.ts': 'tests/client/session-store.client.test.ts',
  'tests/client/evidence-refresh.client.test.ts': 'tests/client/session-store.client.test.ts',
  'tests/client/locale-and-focus-regressions.client.test.ts': 'tests/client/view-render.client.test.ts',
  'tests/client/browser-state-regressions.client.test.ts': 'tests/client/view-render.client.test.ts',
  'tests/client/modal-stack-and-lifecycle.client.test.ts': 'tests/client/dsh-bridge.client.test.ts',
  'tests/engine/csv.test.ts': 'tests/engine/csv.unit.test.ts',
  'tests/engine/hardening.test.ts': 'tests/engine/evidence-and-ledger-integrity.contract.test.ts',
  'tests/engine/health.test.ts': 'tests/engine/health.unit.test.ts',
  'tests/engine/home.test.ts': 'tests/engine/home.contract.test.ts',
  'tests/engine/l1.test.ts': 'tests/engine/l1.unit.test.ts',
  'tests/engine/money.test.ts': 'tests/engine/money.unit.test.ts',
  'tests/engine/overview.test.ts': 'tests/engine/overview.unit.test.ts',
  'tests/engine/quote.test.ts': 'tests/engine/quote.unit.test.ts',
  'tests/engine/rules.test.ts': 'tests/engine/rules.unit.test.ts',
  'tests/engine/snapshot.test.ts': 'tests/engine/snapshot.unit.test.ts',
  'tests/engine/xlsx.test.ts': 'tests/engine/xlsx.unit.test.ts',
  'tests/engine/bugfix.contract.test.ts': 'tests/engine/ledger-edge-regressions.contract.test.ts',
  'tests/engine/hunt-fixes.contract.test.ts': 'tests/engine/deal-core-regressions.contract.test.ts',
  'tests/engine/hunt-parser-fixes.contract.test.ts': 'tests/engine/parser-edge-regressions.contract.test.ts',
  'tests/engine/phase2-audit-fixes.contract.test.ts': 'tests/engine/archetype-audit-regressions.contract.test.ts',
  'tests/engine/e2e-hunt-known-bugs.contract.test.ts': 'tests/engine/board-and-quote-regressions.contract.test.ts',
  'tests/engine/input-contract-hardening.contract.test.ts': 'tests/engine/input-contract-invariants.contract.test.ts',
  'tests/engine/seven-gaps-core.contract.test.ts': 'tests/engine/decimal-days-and-rules-core.contract.test.ts',
  'tests/engine/workflow-wave2-hardening.contract.test.ts': 'tests/engine/workflow-execution-invariants.contract.test.ts',
  'tests/host/host-route.test.ts': 'tests/host/host-route.host.test.ts',
  'tests/host/bugfix.host.test.ts': 'tests/host/host-route-regressions.host.test.ts',
  'tests/host/hunt-host-fixes.host.test.ts': 'tests/host/host-boundary-regressions.host.test.ts',
  'tests/host/wave1-signature-binding.host.test.ts': 'tests/host/ledger-signature-binding.host.test.ts',
  'tests/tools/harness.test.ts': 'tests/tools/harness.tooling.test.ts',
  'tests/tools/metrics.test.ts': 'tests/tools/metrics.tooling.test.ts',
  'tests/tools/tooling.test.ts': 'tests/tools/tooling.tooling.test.ts',
  'tests/tools/bugfix.tooling.test.ts': 'tests/tools/tool-guard-regressions.tooling.test.ts',
  'tests/tools/hunt-guard-fixes.tooling.test.ts': 'tests/tools/readonly-guard-regressions.tooling.test.ts',
  'tests/tools/hunt-tool-fixes.tooling.test.ts': 'tests/tools/deal-tools-regressions.tooling.test.ts',
  'tests/tools/input-contract-hardening.tooling.test.ts': 'tests/tools/input-schema-invariants.tooling.test.ts',
})

export function isAllowedArchivedLegacyPath(relSource: string, relTarget: string): boolean {
  const normSource = relSource.replaceAll('\\', '/')
  const normTarget = relTarget.replaceAll('\\', '/')
  if (!normSource.startsWith('_backlog/_archived/')) return false
  if (normTarget === 'tests/repro' || normTarget.startsWith('tests/repro/')) return true
  return ARCHIVED_MOVED_PATHS.has(normTarget) || Object.hasOwn(CONSOLIDATED_GUARD_REDIRECTS, normTarget)
}
