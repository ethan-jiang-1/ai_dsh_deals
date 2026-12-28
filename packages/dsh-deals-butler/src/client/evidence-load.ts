// An evidence response belongs to exactly one selection and one source version.
// Compare at render time as well as on completion: effects run after React paints.
interface EvidenceReact {
  useEffect: (effect: () => void | (() => void), deps: readonly unknown[]) => void
  useState: <T>(initial: T) => [T, (value: T) => void]
}

export interface EvidenceLoadError extends Error {
  readonly code?: string
}

function makeEvidenceError(message: string, code?: string): EvidenceLoadError {
  const err = new Error(message) as EvidenceLoadError & { code?: string }
  if (code) err.code = code
  return err
}

export function createEvidenceLoader(React: EvidenceReact) {
  const { useEffect, useState } = React
  return function useEvidenceLoad(
    id: string | null | undefined,
    asOf: string | undefined,
    quarter: string | undefined,
    scope: string | undefined,
    version: unknown,
    owner: unknown,
  ) {
    const [reloadTick, setReloadTick] = useState(0)
    const [state, setState] = useState(null as null | {
      id: string
      asOf: string | undefined
      quarter: string | undefined
      scope: string | undefined
      version: unknown
      owner: unknown
      tick: number
      kind: 'loading' | 'ready' | 'error'
      data?: unknown
      error?: string
      errorCode?: string
    })
    const current = state
      && state.id === id
      && state.asOf === asOf
      && state.quarter === quarter
      && state.scope === scope
      && state.version === version
      && state.owner === owner
      && state.tick === reloadTick
      ? state
      : null
    const retry = () => { setReloadTick(reloadTick + 1) }
    useEffect(() => {
      if (!id || typeof fetch !== 'function') return undefined
      const controller = new AbortController()
      let live = true
      const key = { id, asOf, quarter, scope, version, owner, tick: reloadTick }
      setState({ ...key, kind: 'loading' })
      const params = new URLSearchParams({ id })
      if (asOf) params.set('asOf', asOf)
      if (quarter) params.set('quarter', quarter)
      if (scope) params.set('scope', scope)
      fetch(`/deals-butler/evidence?${params.toString()}`, { method: 'GET', cache: 'no-store', credentials: 'same-origin', signal: controller.signal })
        .then(async (response) => {
          const payload = await response.json().catch(() => null) as { ok?: boolean; code?: string; message?: string; evidenceId?: string } | null
          if (!response.ok) {
            const errorCode = typeof payload?.code === 'string' && payload.code.trim() !== ''
              ? payload.code.trim()
              : `HTTP_${response.status}`
            throw makeEvidenceError(payload?.message || `HTTP ${response.status}`, errorCode)
          }
          if (!payload || payload.ok !== true || payload.evidenceId !== id) {
            const errorCode = typeof payload?.code === 'string' && payload.code.trim() !== ''
              ? payload.code.trim()
              : 'EVIDENCE_FAILED'
            throw makeEvidenceError(payload?.message || 'EVIDENCE_FAILED', errorCode)
          }
          if (live) setState({ ...key, kind: 'ready', data: payload })
        })
        .catch((err: unknown) => {
          if (!live || (err && typeof err === 'object' && 'name' in err && err.name === 'AbortError')) return
          const errorCode = err && typeof err === 'object' && 'code' in err && typeof (err as { code?: unknown }).code === 'string'
            ? String((err as { code: string }).code)
            : undefined
          setState({
            ...key,
            kind: 'error',
            error: err instanceof Error ? err.message : String(err),
            ...(errorCode ? { errorCode } : {}),
          })
        })
      return () => { live = false; controller.abort() }
    }, [id, asOf, quarter, scope, version, owner, reloadTick])
    const base = current ?? (id && typeof fetch === 'function' ? { kind: 'loading' as const } : { kind: 'idle' as const })
    return { ...base, retry }
  }
}
