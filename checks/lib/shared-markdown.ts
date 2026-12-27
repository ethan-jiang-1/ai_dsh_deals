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
])

export function isAllowedArchivedLegacyPath(relSource: string, relTarget: string): boolean {
  const normSource = relSource.replaceAll('\\', '/')
  const normTarget = relTarget.replaceAll('\\', '/')
  if (!normSource.startsWith('_backlog/_archived/')) return false
  if (normTarget === 'tests/repro' || normTarget.startsWith('tests/repro/')) return true
  return ARCHIVED_MOVED_PATHS.has(normTarget)
}
