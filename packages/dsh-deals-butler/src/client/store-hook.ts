/**
 * Shared external-store subscription seam for browser views.
 * Prefers React 19's `useSyncExternalStore` (avoids sibling-slot `lanes: 32`
 * stalls) and keeps a small useState/useEffect fallback for hosts without it.
 */
import type { ReactLike } from './client-types.ts'

export interface ExternalStoreLike<T> {
  subscribe(listener: () => void): () => void
  getSnapshot(): T
}

export function createStoreHook<T>(React: ReactLike, store: ExternalStoreLike<T>): () => T {
  if (typeof React.useSyncExternalStore === 'function') {
    return () => React.useSyncExternalStore!(store.subscribe, store.getSnapshot, store.getSnapshot)
  }
  return () => {
    const [snap, setSnap] = React.useState(() => store.getSnapshot())
    React.useEffect(() => {
      const off = store.subscribe(() => setSnap(store.getSnapshot()))
      setSnap((prev) => {
        const cur = store.getSnapshot()
        return cur === prev ? prev : cur
      })
      return off
    }, [])
    return snap
  }
}
