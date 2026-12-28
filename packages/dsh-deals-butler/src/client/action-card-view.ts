/**
 * Native DSH `dsh-client-ui-action-cards` body registration for
 * `deals_review_action`.
 *
 * Uses zero external `zod` package: validates `proposal.details` via the
 * shared duck-typed `dealsActionCardDetailsSchema.safeParse()`. Invalid
 * payloads return the host `fallback` (dismiss-only). Strictly zero top-level
 * React imports and zero explicit `any`.
 */
import {
  DEALS_ACTION_CARD_ACTION,
  DEALS_ACTION_CARD_VERBS,
  dealsActionCardDetailsSchema,
} from '../engine/action-card-contract.ts'

interface ReactLike {
  readonly createElement: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => unknown
  readonly useState: <T>(initial: T) => [T, (next: T | ((prev: T) => T)) => void]
  readonly useRef?: <T>(initial: T) => { current: T }
}

interface UiPrimitivesLike {
  readonly h: (type: unknown, props: Record<string, unknown> | null, ...children: unknown[]) => unknown
  readonly Badge: (props: { readonly tone?: string; readonly children?: unknown }) => unknown
}

interface ActionCardDecisionLike {
  readonly cardId: string
  readonly action: string
  readonly phase: string
}

interface ActionCardBodyProps {
  readonly proposal?: {
    readonly cardId?: string
    readonly action?: string
    readonly title?: string
    readonly brief?: string
    readonly details?: unknown
  }
  readonly decision?: ActionCardDecisionLike
  readonly sessionId?: string
  readonly summary?: unknown
  readonly fallback?: unknown
  readonly act?: (verb: string, payload?: Readonly<Record<string, unknown>>) => Promise<unknown>
  readonly t?: (key: string) => string
}

interface ActionCardsRegistryLike {
  register(spec: {
    readonly action: string
    readonly locale: string
    readonly Body: (props: ActionCardBodyProps) => unknown
  }): () => void
}

interface ActionCardsHostContextLike {
  readonly actionCards?: ActionCardsRegistryLike
  readonly inject?: (services: string[], callback: (scoped: ActionCardsHostContextLike) => void) => unknown
  readonly effect?: (fn: () => unknown, label?: string) => unknown
}

function decisionLabel(phase: string, t: (key: string) => string): string {
  if (phase === 'acknowledged') return t('actionCard.statusAcknowledged')
  if (phase === 'confirmed') return t('actionCard.statusConfirmed')
  return t('actionCard.statusDismissed')
}

export function createDealsActionCardBody(React: ReactLike, ui: UiPrimitivesLike) {
  const { h, Badge } = ui
  return function DealsActionCardBody(props: ActionCardBodyProps) {
    // Unconditional hooks at top level for Rules of Hooks invariance.
    const [busy, setBusy] = React.useState(false)
    const [actionError, setActionError] = React.useState<string | null>(null)
    const inFlightRef = typeof React.useRef === 'function' ? React.useRef(false) : { current: false }
    const translate = typeof props?.t === 'function' ? props.t : (k: string) => k
    const parsed = dealsActionCardDetailsSchema.safeParse(props?.proposal?.details)
    if (!parsed.success) {
      return props?.fallback ?? null
    }
    const details = parsed.data
    const decision = props?.decision

    const runVerb = (verb: string) => {
      if (busy || inFlightRef.current || typeof props?.act !== 'function') return
      inFlightRef.current = true
      setActionError(null)
      setBusy(true)
      Promise.resolve()
        .then(() => props.act!(verb))
        .then((res) => {
          if (!res || (typeof res === 'object' && 'status' in res && ((res as { status?: string }).status === 'refused' || (res as { status?: string }).status === 'unconfirmed'))) {
            setActionError(translate('actionCard.actionFailed'))
          }
        })
        .catch(() => {
          setActionError(translate('actionCard.actionFailed'))
        })
        .finally(() => {
          inFlightRef.current = false
          setBusy(false)
        })
    }

    const bodyContent = details.kind === 'collect-missing-evidence'
      ? [
        h('div', { key: 'head', className: 'dbt-ac-head' },
          h('strong', null, translate('actionCard.evidenceHeading')),
          details.dealTitle ? h(Badge, { tone: 'neutral' }, details.dealTitle) : null,
        ),
        h('ul', { key: 'list', className: 'dbt-ac-list' },
          details.missingItems.map((item, idx) => h('li', { key: `${idx}-${item.slice(0, 12)}` }, item)),
        ),
        details.ownerHint
          ? h('div', { key: 'owner', className: 'dbt-ac-meta' }, `${translate('actionCard.evidenceOwnerPrefix')}: ${details.ownerHint}`)
          : null,
      ]
      : [
        h('div', { key: 'head', className: 'dbt-ac-head' },
          h('strong', null, translate('actionCard.reminderHeading')),
          h(Badge, { tone: 'neutral' }, details.scheduleLabel),
        ),
        h('div', { key: 'cadence', className: 'dbt-ac-meta' },
          `${translate('actionCard.reminderCadenceLabel')}: ${details.cadenceSummary}`),
      ]

    const primaryVerb = details.kind === 'collect-missing-evidence'
      ? DEALS_ACTION_CARD_VERBS.ackChecklist
      : DEALS_ACTION_CARD_VERBS.confirmReminder
    const primaryLabel = details.kind === 'collect-missing-evidence'
      ? translate('actionCard.ackBtn')
      : translate('actionCard.confirmBtn')

    return h('div', {
      className: 'dbt-ac-card',
      'data-testid': `deals-action-card-${details.kind}`,
    },
      props?.summary ?? null,
      ...bodyContent,
      h('p', { className: 'dbt-ac-notice' }, translate('actionCard.readonlyNote')),
      typeof props?.act !== 'function' && !decision
        ? h('p', { className: 'dbt-ac-notice', role: 'status' }, translate('actionCardUnavailable'))
        : null,
      actionError ? h('div', { className: 'dbt-sandbox-banner invalid', role: 'alert' }, actionError) : null,
      decision
        ? h('div', { className: 'dbt-ac-status' },
          h(Badge, { tone: decision.phase === 'dismissed' ? 'neutral' : 'success' },
            decisionLabel(decision.phase, translate)),
        )
        : h('div', { className: 'dbt-ac-actions' },
          h('button', {
            type: 'button',
            className: 'dbt-btn dbt-btn-primary',
            disabled: busy || typeof props?.act !== 'function',
            'data-action-verb': primaryVerb,
            onClick: () => runVerb(primaryVerb),
          }, busy ? translate('actionCard.busyLabel') : primaryLabel),
          h('button', {
            type: 'button',
            className: 'dbt-btn',
            disabled: busy || typeof props?.act !== 'function',
            'data-action-verb': 'dismiss',
            onClick: () => runVerb('dismiss'),
          }, translate('actionCard.dismissBtn')),
        ),
    )
  }
}

export function registerDealsActionCard(
  ctx: ActionCardsHostContextLike,
  ns: string,
  React: ReactLike,
  ui: UiPrimitivesLike,
): boolean {
  const Body = createDealsActionCardBody(React, ui)
  const attach = (registry: ActionCardsRegistryLike, scopeCtx: ActionCardsHostContextLike) => {
    const dispose = registry.register({
      action: DEALS_ACTION_CARD_ACTION,
      locale: ns,
      Body,
    })
    if (typeof scopeCtx.effect === 'function' && typeof dispose === 'function') {
      scopeCtx.effect(() => dispose, 'deals-butler: deals_review_action card body')
    }
  }
  if (typeof ctx?.inject === 'function') {
    let attached = false
    ctx.inject(['actionCards'], (scoped) => {
      if (scoped.actionCards && typeof scoped.actionCards.register === 'function') {
        attach(scoped.actionCards, scoped)
        attached = true
      }
    })
    return attached
  }
  if (ctx?.actionCards && typeof ctx.actionCards.register === 'function') {
    attach(ctx.actionCards, ctx)
    return true
  }
  return false
}
