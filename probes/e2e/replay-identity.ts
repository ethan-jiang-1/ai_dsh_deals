/**
 * Single replay-identity source for `--replay`.
 *
 * Main Story Charter ids and the six historical subcheck synthetic ids share one
 * resolver. Subcheck ids keep their original executor, fixture, locale, and
 * isolation mode; they are never rewritten onto the parent charter.
 */
import { getCharterById, type StoryCharter } from './charters.ts'
import type { FixtureId } from './fixtures.ts'

export type PartialTableFixtureId = 'v8-contracts-only' | 'v8-quotes-only' | 'v8-opps-only'

export type ReplayIdentity =
  | {
    readonly kind: 'charter'
    readonly scenarioId: string
    readonly fixtureId: FixtureId
    readonly charter: StoryCharter
  }
  | {
    readonly kind: 'partial-table'
    readonly scenarioId: `US-V8-07-${PartialTableFixtureId}`
    readonly fixtureId: PartialTableFixtureId
    readonly locale: 'zh'
    readonly demo: false
    readonly shellMode: 'standalone'
    readonly isolation: 'reusable'
    readonly stepId: 'partial-load'
  }
  | {
    readonly kind: 'shared-profile'
    readonly scenarioId: 'US-V8-06-shared'
    readonly fixtureId: 'v8-shared-profile'
    readonly locale: 'zh'
    readonly demo: true
    readonly shellMode: 'shared'
    readonly isolation: 'shared'
    readonly stepId: 'shared-shell-mode'
  }
  | {
    readonly kind: 'shared-studio'
    readonly scenarioId: 'US-V8-12-shared'
    readonly fixtureId: 'v8-shared-profile'
    readonly locale: 'zh'
    readonly demo: true
    readonly shellMode: 'shared'
    readonly isolation: 'shared'
    readonly stepId: 'shared-studio-landing'
  }
  | {
    readonly kind: 'en-empty'
    readonly scenarioId: 'US-V8-11-en-empty'
    readonly fixtureId: 'v8-empty'
    readonly locale: 'en'
    readonly demo: false
    readonly shellMode: 'standalone'
    readonly isolation: 'reusable'
    readonly stepId: 'en-empty-day0'
  }

const SUBCHECK_IDENTITIES: Readonly<Record<string, Exclude<ReplayIdentity, { kind: 'charter' }>>> = {
  'US-V8-07-v8-contracts-only': {
    kind: 'partial-table',
    scenarioId: 'US-V8-07-v8-contracts-only',
    fixtureId: 'v8-contracts-only',
    locale: 'zh',
    demo: false,
    shellMode: 'standalone',
    isolation: 'reusable',
    stepId: 'partial-load',
  },
  'US-V8-07-v8-quotes-only': {
    kind: 'partial-table',
    scenarioId: 'US-V8-07-v8-quotes-only',
    fixtureId: 'v8-quotes-only',
    locale: 'zh',
    demo: false,
    shellMode: 'standalone',
    isolation: 'reusable',
    stepId: 'partial-load',
  },
  'US-V8-07-v8-opps-only': {
    kind: 'partial-table',
    scenarioId: 'US-V8-07-v8-opps-only',
    fixtureId: 'v8-opps-only',
    locale: 'zh',
    demo: false,
    shellMode: 'standalone',
    isolation: 'reusable',
    stepId: 'partial-load',
  },
  'US-V8-06-shared': {
    kind: 'shared-profile',
    scenarioId: 'US-V8-06-shared',
    fixtureId: 'v8-shared-profile',
    locale: 'zh',
    demo: true,
    shellMode: 'shared',
    isolation: 'shared',
    stepId: 'shared-shell-mode',
  },
  'US-V8-12-shared': {
    kind: 'shared-studio',
    scenarioId: 'US-V8-12-shared',
    fixtureId: 'v8-shared-profile',
    locale: 'zh',
    demo: true,
    shellMode: 'shared',
    isolation: 'shared',
    stepId: 'shared-studio-landing',
  },
  'US-V8-11-en-empty': {
    kind: 'en-empty',
    scenarioId: 'US-V8-11-en-empty',
    fixtureId: 'v8-empty',
    locale: 'en',
    demo: false,
    shellMode: 'standalone',
    isolation: 'reusable',
    stepId: 'en-empty-day0',
  },
}

export const SUBCHECK_REPLAY_IDS = Object.freeze(Object.keys(SUBCHECK_IDENTITIES))

export function resolveReplayIdentity(scenarioId: string): ReplayIdentity | undefined {
  const subcheck = SUBCHECK_IDENTITIES[scenarioId]
  if (subcheck) return subcheck
  const charter = getCharterById(scenarioId)
  if (!charter) return undefined
  return {
    kind: 'charter',
    scenarioId: charter.id,
    fixtureId: charter.fixtureId,
    charter,
  }
}

export function assertReplayFixtureMatch(identity: ReplayIdentity, fixtureId: string): void {
  if (identity.fixtureId !== fixtureId) {
    throw new Error(
      `Replay fixture mismatch for ${identity.scenarioId}: manifest fixtureId=${fixtureId}, expected ${identity.fixtureId}`,
    )
  }
}
