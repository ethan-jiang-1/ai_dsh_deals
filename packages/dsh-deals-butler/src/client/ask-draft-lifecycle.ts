/** One transaction owner for asynchronous user-draft submission. */
interface DraftHooks {
  useRef: <T>(initial: T) => { current: T }
  useEffect: (effect: () => void | (() => void), deps: readonly unknown[]) => void
}

/** Drafts and in-flight submissions outlive a drawer, but not its Home owner. */
export function createAskDraftOwner() {
  const entries = new Map<string, { value: string; revision: number; pending: object | null }>()
  const listeners = new Set<() => void>()
  const entry = (scope: string) => {
    let item = entries.get(scope)
    if (!item) {
      item = { value: '', revision: 0, pending: null }
      entries.set(scope, item)
    }
    return item
  }
  const emit = () => { for (const listener of listeners) listener() }
  return {
    get(scope: string) { return entry(scope).value },
    subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } },
    edit(scope: string, value: string) {
      const item = entry(scope)
      if (item.value === value) return
      item.value = value
      item.revision++
      emit()
    },
    async submit(scope: string, launch: (text: string) => unknown) {
      const item = entry(scope)
      const text = item.value.trim()
      if (!text || item.pending) return
      const token = {}
      const revision = item.revision
      item.pending = token
      try {
        const result = await launch(text)
        if (item.pending === token && item.revision === revision && acceptsDraft(result)) {
          item.value = ''
          item.revision++
          emit()
        }
      } catch {
        // The retained draft remains retryable on failure.
      } finally {
        if (item.pending === token) item.pending = null
      }
    },
  }
}

function acceptsDraft(result: unknown) {
  if (!result || typeof result !== 'object') return false
  return ('ok' in result && result.ok === true)
    || ('status' in result && result.status === 'parked'
      && 'draftId' in result && typeof result.draftId === 'string' && result.draftId !== '')
}

export function useAskDraftLifecycle(
  hooks: DraftHooks,
  scope: string,
  value: string,
  setValue: (value: string) => void,
) {
  const ref = hooks.useRef({ scope, value, revision: 0, pending: null as object | null, mounted: true })
  const state = ref.current
  if (state.scope !== scope) {
    state.scope = scope
    state.value = value
    state.revision++
    state.pending = null
  } else if (state.value !== value) {
    state.value = value
    state.revision++
  }
  hooks.useEffect(() => {
    state.mounted = true
    return () => { state.mounted = false; state.pending = null }
  }, [])

  function edit(next: string) {
    if (state.value !== next) {
      state.value = next
      state.revision++
    }
    setValue(next)
  }

  async function submit(launch: (text: string) => unknown) {
    const text = state.value.trim()
    if (!text || state.pending) return
    const token = {}
    const submittedScope = state.scope
    const submittedRevision = state.revision
    state.pending = token
    try {
      const result = await launch(text)
      if (state.mounted && state.pending === token && state.scope === submittedScope
          && state.revision === submittedRevision && acceptsDraft(result)) {
        edit('')
      }
    } catch {
      // A rejected launch must not consume the only copy of the user's draft.
    } finally {
      if (state.pending === token) state.pending = null
    }
  }
  return { edit, submit }
}
