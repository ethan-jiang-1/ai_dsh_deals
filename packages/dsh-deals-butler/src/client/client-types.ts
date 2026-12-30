/**
 * Type-only browser-safe declarations shared across `src/client/`.
 *
 * Strictly zero runtime values or imports: every consumer must use
 * `import type` so `tools/build/build-plugin.ts` bundles zero extra modules.
 */
import type { HomeSnapshot } from '../engine/home.ts'

/** Canonical wire snapshot exported from `src/engine/home.ts` (type-only). */
export type { HomeSnapshot }

export type UnknownRecord = Record<string, unknown>

export type ClientChild = unknown

export type ClientElement = unknown

export type RenderFactorySlotFn = (
  name: string,
  props: Record<string, unknown>,
  options?: { readonly fallback?: ClientChild },
) => ClientChild

export type ClientComponent<P = never> = (props: P) => ClientChild

export interface ClientEvidenceLike {
  readonly evidenceId?: string
  readonly file?: string
  readonly locator?: string
  readonly excerpt?: string
  readonly verified?: boolean
  readonly kind?: string
}

export interface ClientSnapshotSectionLike {
  readonly sources?: {
    readonly read?: readonly {
      readonly kind?: string
      readonly file: string
      readonly origin?: string
      readonly sourceType?: string
      readonly format?: string
      readonly sheet?: string
      readonly rows?: number
      readonly reason?: string
      readonly warnings?: readonly string[]
    }[]
    readonly skipped?: readonly {
      readonly kind?: string
      readonly file: string
      readonly reason?: string
    }[]
  }
  readonly unknowns?: readonly {
    readonly item: string
    readonly reason: string
    readonly needed?: string
  }[]
  readonly assumptions?: readonly string[]
  readonly rulesSource?: {
    readonly file: string
    readonly status?: string
    readonly reason?: string
  } | null
  readonly rulesWarnings?: readonly string[]
  readonly [key: string]: unknown
}

export interface ClientSnapshotLike {
  readonly ok?: boolean
  readonly code?: string
  readonly message?: string
  readonly shellMode?: string
  readonly asOf?: string
  readonly quarter?: string
  readonly generatedAt?: string
  readonly demo?: boolean
  readonly dataDir?: string
  readonly ledgerSignature?: string
  readonly workspaceBinding?: {
    readonly expectedWorkspaceDir?: string
    readonly sharedViaEnv?: boolean
    readonly autoCreateAllowed?: boolean
    readonly dataDir?: string
    readonly [key: string]: unknown
  }
  readonly freshness?: {
    readonly available?: boolean
    readonly lagDays?: number
    readonly l1Count?: number
    readonly source?: string
    readonly lastCoveredDate?: string
    readonly [key: string]: unknown
  }
  readonly effectiveRules?: {
    readonly highConfidenceMinBps?: number
    readonly quote?: {
      readonly floorMarginBps?: number
      readonly targetMarginBps?: number
      readonly minAdvanceRatioBps?: number | null
      readonly maxStandardWarrantyYears?: number | null
      readonly fundingDaysAlert?: number | null
      readonly [key: string]: unknown
    }
    readonly [key: string]: unknown
  }
  readonly rulesOverrides?: UnknownRecord
  readonly overview?: ClientSnapshotSectionLike & {
    readonly headline?: string
    readonly quarter?: string
    readonly asOf?: string
    readonly gapCents?: number | null
    readonly figures?: {
      readonly gapCents?: number | null
      readonly targetCents?: number | null
      readonly signedCents?: number | null
      readonly highConfidenceCents?: number | null
      readonly confidence?: { readonly gap?: string; readonly signed?: string; readonly highConfidence?: string; readonly target?: string; readonly [key: string]: unknown }
      readonly [key: string]: unknown
    }
    readonly figureEvidence?: { readonly target?: readonly unknown[]; readonly signed?: readonly unknown[]; readonly highConfidence?: readonly unknown[]; readonly [key: string]: unknown }
    readonly gapCoverage?: {
      readonly deals?: readonly {
        readonly opportunityId?: string
        readonly name?: string
        readonly stage?: string
        readonly amountCents?: number | null
        readonly probabilityBps?: number | null
        readonly missingCondition?: string
        readonly evidence?: readonly unknown[]
        readonly [key: string]: unknown
      }[]
      readonly [key: string]: unknown
    }
    readonly weekOverWeek?: {
      readonly available?: boolean
      readonly reason?: string
      readonly baselineCapturedAt?: string
      readonly changes?: readonly {
        readonly opportunityId?: string
        readonly name?: string
        readonly field?: string
        readonly deltaCents?: number | null
        readonly fromStage?: string
        readonly toStage?: string
        readonly fromCents?: number | null
        readonly toCents?: number | null
        readonly reason?: string | null
        readonly evidence?: readonly unknown[]
        readonly [key: string]: unknown
      }[]
      readonly [key: string]: unknown
    }
    readonly collections?: {
      readonly available?: boolean
      readonly reason?: string | null
      readonly dueCents?: number | null
      readonly receivedCents?: number | null
      readonly outstandingCents?: number | null
      readonly overdueCents?: number | null
      readonly evidence?: readonly unknown[]
      readonly items?: readonly {
        readonly contractId?: string | null
        readonly customer?: string | null
        readonly dueDate?: string | null
        readonly overdue?: boolean | null
        readonly overdueDays?: number | null
        readonly dueCents?: number | null
        readonly receivedCents?: number | null
        readonly outstandingCents?: number | null
        readonly evidence?: readonly ClientEvidenceLike[]
        readonly [key: string]: unknown
      }[]
      readonly reconciliation?: {
        readonly available?: boolean
        readonly items?: readonly {
          readonly sourceSystem?: string
          readonly period?: string
          readonly accountingArCents?: number | null
          readonly note?: string
          readonly evidence?: readonly unknown[]
        }[]
        readonly [key: string]: unknown
      }
      readonly [key: string]: unknown
    }
    readonly thresholdPreviewPool?: readonly unknown[] | null
  }
  readonly health?: ClientSnapshotSectionLike & {
    readonly opportunityTableRead?: boolean
    readonly checkedCount?: number
    readonly flaggedDealCount?: number
    readonly unknownDealCount?: number
    readonly headline?: string
    readonly attention?: readonly UnknownRecord[]
    readonly needsVerification?: readonly UnknownRecord[]
    readonly opportunities?: readonly {
      readonly opportunityId?: string
      readonly customer?: string
      readonly name?: string
      readonly amountCents?: number | null
      readonly stage?: string
      readonly archetypeId?: string
      readonly health?: { readonly label?: string; readonly flaggedCount?: number; readonly unknownCount?: number; readonly [key: string]: unknown }
      readonly risks?: readonly {
        readonly id?: string
        readonly label?: string
        readonly state?: string
        readonly confidence?: string
        readonly detail?: string
        readonly reasoning?: string
        readonly evidence?: readonly ClientEvidenceLike[]
        readonly [key: string]: unknown
      }[]
      readonly evidence?: readonly ClientEvidenceLike[]
      readonly [key: string]: unknown
    }[]
  }
  readonly quotes?: ClientSnapshotSectionLike & {
    readonly quotesTableRead?: boolean
    readonly confidence?: string
    readonly headline?: string
    readonly quotes?: readonly {
      readonly quoteId?: string
      readonly customer?: string
      readonly project?: string
      readonly projectType?: string
      readonly verdict?: string
      readonly verdictReason?: string
      readonly confidence?: string
      readonly trueMarginBps?: number | null
      readonly floorMarginBps?: number | null
      readonly targetMarginBps?: number | null
      readonly floorPriceCents?: number | null
      readonly targetPriceCents?: number | null
      readonly opportunityId?: string | null
      readonly archetypeId?: string
      readonly costs?: {
        readonly grossMarginBps?: number | null
        readonly categories?: readonly { readonly label?: string; readonly cents?: number | null }[]
        readonly totalCents?: number | null
        readonly revenueExVatCents?: number | null
        readonly [key: string]: unknown
      }
      readonly inputs?: {
        readonly quoteAmountCents?: number | null
        readonly advanceRatioBps?: number | null
        readonly warrantyYears?: number | null
        readonly fundingDays?: number | null
        readonly [key: string]: unknown
      }
      readonly quoteRules?: {
        readonly minAdvanceRatioBps?: number | null
        readonly maxStandardWarrantyYears?: number | null
        readonly fundingDaysAlert?: number | null
        readonly [key: string]: unknown
      }
      readonly mustNegotiate?: readonly { readonly key?: string; readonly label?: string; readonly demand?: string }[]
      readonly sensitivity?: readonly { readonly key?: string; readonly label?: string; readonly marginBps?: number | null; readonly deltaBps?: number | null }[]
      readonly historyDeviation?: {
        readonly available?: boolean
        readonly reason?: string
        readonly projectType?: string
        readonly sampleSize?: number
        readonly evidence?: readonly unknown[]
        readonly items?: readonly {
          readonly key?: string
          readonly label?: string
          readonly currentText?: string
          readonly baselineText?: string
          readonly deviationBps?: number | null
          readonly direction?: string
          readonly flagged?: boolean
        }[]
        readonly [key: string]: unknown
      }
      readonly evidence?: readonly ClientEvidenceLike[]
      readonly unknowns?: readonly { readonly item?: string; readonly reason?: string; readonly needed?: string }[]
      readonly [key: string]: unknown
    }[]
    readonly invalidQuotes?: readonly { readonly quoteId?: string; readonly row?: number; readonly reason?: string }[]
  }
  readonly crossBrief?: {
    readonly priorityAlerts?: readonly UnknownRecord[]
    readonly quoteOpportunityLinks?: Readonly<Record<string, string | null>>
    readonly [key: string]: unknown
  }
  readonly dealBoard?: {
    readonly unknowns?: readonly { readonly item: string; readonly reason: string; readonly needed?: string }[]
    readonly deals?: readonly {
      readonly id?: string
      readonly sourceId?: string
      readonly quoteId?: string | null
      readonly alternateQuoteIds?: readonly string[]
      readonly archetypeId?: string
      readonly stage?: string
      readonly evidences?: readonly {
        readonly kind?: string
        readonly file: string
        readonly excerpt?: string
        readonly evidenceId?: string
      }[]
      readonly [key: string]: unknown
    }[]
    readonly [key: string]: unknown
  }
  readonly archetypes?: {
    readonly blueprints?: readonly {
      readonly id?: string
      readonly code?: string
      readonly slug?: string
      readonly nameZh?: string
      readonly nameEn?: string
      readonly summaryZh?: string
      readonly summaryEn?: string
      readonly customized?: boolean
      readonly clauseRules?: readonly { readonly id?: string; readonly [key: string]: unknown }[]
      readonly [key: string]: unknown
    }[]
    readonly workflows?: readonly {
      readonly id: string
      readonly title?: string
      readonly summary?: string
      readonly titleEn?: string
      readonly summaryEn?: string
      readonly v2Summary?: { readonly steps?: readonly unknown[]; readonly [key: string]: unknown }
      readonly [key: string]: unknown
    }[]
    readonly [key: string]: unknown
  } | null
  readonly remoteCache?: { readonly conflicts?: readonly object[] }
  readonly hybridSources?: {
    readonly configured?: unknown
    readonly hasMapping?: unknown
    readonly mappingUnit?: unknown
    readonly hasGuardPolicy?: unknown
    readonly allowlistedMcpCount?: unknown
    readonly [key: string]: unknown
  }
  readonly [key: string]: unknown
}

export interface ClientRef<T> {
  current: T
}

export type ClientStateSetter<S> = (value: S | ((prev: S) => S)) => void

export interface ReactLike {
  createElement(type: unknown, props?: UnknownRecord | null, ...children: ClientChild[]): ClientElement
  cloneElement?(element: ClientElement, props?: UnknownRecord | null, ...children: ClientChild[]): ClientElement
  isValidElement?(value: unknown): boolean
  Fragment?: unknown
  useState<S>(initial: S | (() => S)): [S, ClientStateSetter<S>]
  useEffect(effect: () => void | (() => void), deps?: readonly unknown[]): void
  useCallback<T extends (...args: never[]) => unknown>(fn: T, deps: readonly unknown[]): T
  useMemo?<T>(factory: () => T, deps: readonly unknown[]): T
  useRef?<T>(initial: T): ClientRef<T>
  useRef?<T>(initial: T | null): ClientRef<T | null>
  useSyncExternalStore?<T>(
    subscribe: (onStoreChange: () => void) => () => void,
    getSnapshot: () => T,
    getServerSnapshot?: () => T,
  ): T
}

export interface ClientModuleRequire {
  (specifier: 'react'): ReactLike
  (specifier: string): unknown
}

export type TranslatorFn = (key: string, params?: Record<string, unknown>) => string

export type ClientEventLike = {
  readonly target?: { readonly value?: string; readonly checked?: boolean; readonly files?: FileList | null; readonly closest?: (selector: string) => Element | null } | null
  readonly currentTarget?: { readonly value?: string; readonly closest?: (selector: string) => Element | null; readonly contains?: (node: unknown) => boolean; readonly getBoundingClientRect?: () => DOMRect } | null
  readonly key?: string
  readonly code?: string
  readonly shiftKey?: boolean
  readonly metaKey?: boolean
  readonly ctrlKey?: boolean
  readonly altKey?: boolean
  readonly defaultPrevented?: boolean
  readonly nativeEvent?: { readonly isComposing?: boolean }
  preventDefault?(): void
  stopPropagation?(): void
}

export interface ClientRouteHandler {
  (req?: unknown): unknown
}

export interface ClientRightbarResult {
  readonly ok: boolean
  readonly changed?: boolean
  readonly error?: string
}

export interface ClientTabInfoLike {
  readonly tab?: {
    readonly id?: string
    readonly actions?: {
      readonly openTab?: (kind: string, opts?: { readonly replaceTab?: boolean; readonly preferNewPane?: boolean }) => void
      readonly close?: () => void
    }
  }
}

export interface ClientDocumentPortalLike {
  (props: {
    readonly children?: ClientChild
    readonly onKeyDown?: (event: KeyboardEvent) => void
    readonly onKeyDownCapture?: (event: KeyboardEvent) => void
  }): ClientElement
}

export interface ClientSidebarRightLike {
  readonly mounted?: { readonly getSnapshot?: () => unknown }
  readonly isExpanded?: () => boolean
  readonly toggleExpanded?: () => void
  readonly openTab?: (kind: string, opts?: { readonly replaceTab?: string; readonly preferNewPane?: boolean; readonly revealIfOpened?: boolean }) => void
  readonly openTabIn?: (sessionId: string, kind: string) => void
  readonly openContent?: (kind: string, params: UnknownRecord, opts?: UnknownRecord) => void
  readonly openResource?: (address: string, opts?: { readonly preferNewPane?: boolean; readonly destination?: 'sidebar' | 'float' }) => void
  readonly [key: string]: unknown
}

export interface ClientModelSelectionLike {
  readonly provider: string
  readonly model: string
  readonly reasoningEffort?: string
}

export interface ClientModelEntryLike {
  readonly id: string
  readonly name?: string
  readonly reasoning?: {
    readonly defaultEffort?: string
  }
}

export interface ClientModelGroupLike {
  readonly id: string
  readonly name?: string
  readonly models?: readonly ClientModelEntryLike[]
}

export interface ClientModelDirectoryStateLike {
  readonly status?: string
  readonly routable?: boolean | null
  readonly current?: ClientModelSelectionLike | null
  readonly groups?: readonly ClientModelGroupLike[]
  readonly failures?: readonly unknown[]
  readonly pending?: ClientModelSelectionLike | null
  readonly error?: string | null
}

export interface ClientModelDirectoryLike {
  readonly store?: {
    readonly getSnapshot?: () => ClientModelDirectoryStateLike
    readonly subscribe?: (listener: () => void) => () => void
  }
  readonly select?: (selection: ClientModelSelectionLike) => Promise<{
    readonly ok?: boolean
    readonly error?: { readonly code?: string; readonly message?: string }
  }>
}

export interface ClientModelDirectoriesLike {
  readonly directoryFor?: (sessionId: string) => ClientModelDirectoryLike
}

export interface ClientHostContextLike {
  readonly pluginId?: string
  readonly locale?: {
    readonly register?: (ns: string, dicts: UnknownRecord) => () => void
    readonly bind?: (ns: string) => TranslatorFn
    readonly subscribe?: (listener: () => void) => () => void
    readonly [key: string]: unknown
  }
  readonly i18n?: {
    register?: (locale: string, messages: Record<string, string>) => () => void
    t?: TranslatorFn
    getLocale?: () => string
    onChange?: (listener: (locale: string) => void) => () => void
  }
  readonly layout?: {
    readonly panelInfo?: {
      readonly getSnapshot?: () => { readonly activePanelId?: string | null }
      readonly subscribe?: (listener: () => void) => () => void
    }
    readonly selectPanel?: (panelId: string | null) => void
    readonly nav?: { register?: (entry: UnknownRecord) => () => void }
    readonly slot?: { register?: (name: string, entry: UnknownRecord) => () => void }
    readonly panel?: { register?: (entry: UnknownRecord) => () => void }
    readonly view?: { register?: (entry: UnknownRecord) => () => void }
    readonly route?: { register?: (entry: UnknownRecord) => () => void }
    register?: (entry: UnknownRecord) => () => void
    readonly [key: string]: unknown
  }
  readonly slots?: {
    readonly register?: (entry: UnknownRecord, component?: unknown) => () => void
    readonly inject?: (name: string, factory: () => unknown) => (() => void) | void
  }
  readonly ui?: {
    readonly register?: (entry: UnknownRecord) => () => void
    readonly slot?: { register?: (name: string, entry: UnknownRecord) => () => void }
    readonly toast?: (message: string, opts?: UnknownRecord) => void
  }
  readonly toolViews?: {
    register?: (name: string, renderer: unknown) => () => void
  }
  readonly toolView?: {
    register?: (name: string, renderer: unknown) => () => void
  }
  readonly theme?: {
    get?: () => string
    onChange?: (listener: (theme: string) => void) => () => void
  }
  readonly router?: {
    navigate?: (path: string) => void
    push?: (path: string) => void
    current?: () => string
  }
  readonly sidebarRight?: ClientSidebarRightLike
  readonly sidebarRightTabs?: { readonly register?: (def: UnknownRecord) => () => void; readonly [key: string]: unknown }
  readonly sessions?: {
    readonly list?: { readonly getSnapshot?: () => { readonly ids?: readonly string[]; readonly byId?: Readonly<Record<string, UnknownRecord>> } }
    readonly scope?: (sid: string) => unknown
    readonly create?: (opts: { readonly workspaceId: string; readonly agentPreset: string }) => Promise<string | null | undefined>
    readonly [key: string]: unknown
  }
  readonly workspaces?: {
    readonly list?: {
      readonly getSnapshot?: () => { readonly phase?: string; readonly items?: readonly { readonly path?: string; readonly workspaceId?: string; readonly id?: string }[] }
      readonly subscribe?: (listener: () => void) => () => void
    }
    readonly create?: (input: { readonly path: string }) => Promise<{ readonly workspaceId?: string; readonly id?: string } | null | undefined>
    readonly initializeDefault?: () => Promise<{ readonly workspaceId?: string; readonly id?: string } | null | undefined>
    readonly [key: string]: unknown
  }
  readonly uiWorkspace?: {
    readonly startSession?: (workspaceId: string | undefined, options: { agentPreset: string; prompt?: string; whenDraftExists?: 'keep' | 'append' | 'replace' }) => void
    readonly openSession?: (sessionId: string) => void
    readonly [key: string]: unknown
  }
  readonly conversation?: {
    readonly input?: { readonly for?: (actx: unknown) => { readonly setDraft?: (text: string) => void } | null }
    readonly [key: string]: unknown
  }
  readonly uiConversation?: {
    readonly views?: { readonly register?: (def: UnknownRecord) => () => void; readonly entries?: () => unknown }
    readonly [key: string]: unknown
  }
  readonly shortcuts?: {
    readonly runtime?: string
    readonly platform?: string
    readonly catalog?: { readonly getSnapshot?: () => readonly { readonly id?: string; readonly binding?: { readonly code?: string; readonly modifiers?: readonly string[] } }[] }
    readonly register?: (def: UnknownRecord) => () => void
    readonly [key: string]: unknown
  }
  readonly resources?: { readonly register?: (def: UnknownRecord) => () => void; readonly [key: string]: unknown }
  readonly inputTriggers?: { readonly registerSource?: (def: UnknownRecord) => () => void; readonly [key: string]: unknown }
  readonly contextMenus?: { readonly register?: (def: UnknownRecord) => () => void; readonly [key: string]: unknown }
  readonly commandUi?: UnknownRecord
  readonly modelDirectories?: ClientModelDirectoriesLike
  readonly remote?: {
    readonly models?: {
      readonly catalog?: () => Promise<{
        readonly ok?: boolean
        readonly value?: {
          readonly default?: ClientModelSelectionLike
          readonly groups?: readonly ClientModelGroupLike[]
        }
      }>
    }
    readonly [key: string]: unknown
  }
  readonly session?: UnknownRecord
  readonly chat?: UnknownRecord
  readonly connectors?: UnknownRecord
  readonly pluginManager?: UnknownRecord
  readonly logger?: {
    warn?: (message: string) => void
    error?: (message: string) => void
    info?: (message: string) => void
  }
  get?(service: string): unknown
  effect?(fn: () => unknown, label?: string): (() => void) | void
  on?(event: string, listener: (...args: unknown[]) => unknown): () => void
  inject?(deps: string[], callback: (ctx: ClientHostContextLike) => unknown): (() => void) | { readonly dispose?: () => unknown } | void
  [key: string]: unknown
}
