import { readFileSync } from 'node:fs'
import vm from 'node:vm'
import React from 'react'
import ReactDOMServer from 'react-dom/server'

export const BUNDLE = new URL('../../packages/dsh-deals-butler/lib/client/index.js', import.meta.url)

/**
 * Load the shipped client bundle the same way the client tests do, with real
 * React so we can use React.createElement / renderToStaticMarkup.
 */
export function loadPlugin(reactImpl: any = React, fetchImpl?: (...args: any[]) => any) {
  let definition: any
  const window: any = {
    __ModuleLoader__: {
      load(value: any) {
        definition = value
      },
    },
  }
  vm.runInNewContext(readFileSync(BUNDLE, 'utf8'), {
    window,
    fetch: fetchImpl ?? (async () => new Response('{}', { status: 200 })),
    AbortController,
    URLSearchParams,
    console,
  })
  return definition.factory((name: any) => {
    if (name === 'react') return reactImpl
    throw new Error(`unexpected client module: ${name}`)
  })
}

/* ------------------------------------------------------------------ *
 * Minimal React hooks runtime for driving stateful client components.
 * Only the hooks the deals client actually uses: useState/useRef/
 * useMemo/useCallback/useEffect.
 * ------------------------------------------------------------------ */

type Slot = any
let active: RuntimeLike | null = null

class RuntimeLike {
  hooks: Slot[] = []
  cursor = 0
  queued = false
  effects: any[] = []
  rendering = false
  renderFn: () => void = () => {}
}

function depsChanged(prev: any, next: any) {
  if (prev === undefined) return true
  if (!Array.isArray(prev) || !Array.isArray(next)) return true
  if (prev.length !== next.length) return true
  for (let i = 0; i < prev.length; i++) if (!Object.is(prev[i], next[i])) return true
  return false
}

export const hookReact = {
  ...React,
  createElement(type: unknown, props?: Record<string, unknown> | null, ...children: unknown[]): unknown {
    return (React.createElement as (...args: any[]) => unknown)(type, props, ...children)
  },
  useState<S>(initial: S | (() => S)): [S, (next: S | ((prev: S) => S)) => void] {
    if (!active) return React.useState(initial)
    const rt = active
    const i = rt.cursor++
    if (rt.hooks.length <= i) {
      rt.hooks[i] = { state: typeof initial === 'function' ? (initial as () => S)() : initial }
    }
    const slot = rt.hooks[i]
    const setState = (next: S | ((prev: S) => S)) => {
      const value = typeof next === 'function' ? (next as (prev: S) => S)(slot.state) : next
      if (!Object.is(value, slot.state)) {
        slot.state = value
        rt.queued = true
        if (rt.rendering) return
        rt.renderFn()
      }
    }
    return [slot.state, setState]
  },
  useRef<T>(initial: T): { current: T } {
    if (!active) return React.useRef(initial)
    const rt = active
    const i = rt.cursor++
    if (rt.hooks.length <= i) rt.hooks[i] = { ref: { current: initial } }
    return rt.hooks[i].ref
  },
  useMemo<T>(factory: () => T, deps?: readonly unknown[]): T {
    if (!active) return React.useMemo(factory, deps ?? [])
    const rt = active
    const i = rt.cursor++
    if (rt.hooks.length <= i || depsChanged(rt.hooks[i].deps, deps)) {
      const value = factory()
      rt.hooks[i] = { value, deps }
    }
    return rt.hooks[i].value
  },
  useCallback<T extends (...args: never[]) => unknown>(fn: T, deps?: readonly unknown[]): T {
    return hookReact.useMemo(() => fn, deps)
  },
  useEffect(create: () => void | (() => void), deps?: readonly unknown[]): void {
    if (!active) { React.useEffect(create, deps); return undefined }
    const rt = active
    const i = rt.cursor++
    rt.effects.push({ index: i, create, deps })
    return undefined
  },
  useSyncExternalStore<T>(
    subscribe: (onStoreChange: () => void) => () => void,
    getSnapshot: () => T,
    _getServerSnapshot?: () => T,
  ): T {
    const [snap, setSnap] = hookReact.useState<T>(() => getSnapshot())
    hookReact.useEffect(() => {
      const check = () => {
        const next = getSnapshot()
        setSnap((prev) => (Object.is(prev, next) ? prev : next))
      }
      const unsub = subscribe(check)
      check()
      return unsub
    }, [subscribe, getSnapshot])
    return Object.is(snap, getSnapshot()) ? snap : getSnapshot()
  },
}

/**
 * Mount a component as a root with the hook runtime. This is a test harness,
 * not a browser: children returned as React elements are not rendered by
 * React; use helpers below to walk/invoke them and call a child's
 * `element.type(props)` yourself when a nested component is needed.
 */
export function mount(Component: any, initialProps: any) {
  const rt = new RuntimeLike()
  let props = initialProps
  let element: any = null
  let guard = 0

  const flushEffects = () => {
    const pending = rt.effects
    rt.effects = []
    for (const { index, create, deps } of pending) {
      const slot = rt.hooks[index]
      if (slot === undefined) {
        // A fresh effect slot has no previous deps: leave `deps` absent so the
        // depsChanged() check below is true and the mount effect runs once.
        rt.hooks[index] = { cleanup: undefined }
      }
      const hook = rt.hooks[index]
      if (!('deps' in hook) || depsChanged(hook.deps, deps)) {
        if (typeof hook.cleanup === 'function') hook.cleanup()
        hook.deps = deps
        hook.cleanup = create()
      }
    }
  }

  const renderNow = () => {
    while (true) {
      guard += 1
      if (guard > 100) throw new Error('hook runtime: render loop did not converge')
      rt.queued = false
      rt.cursor = 0
      rt.effects = []
      rt.rendering = true
      active = rt
      try {
        element = Component(props)
        flushEffects()
      } finally {
        active = null
        rt.rendering = false
      }
      if (!rt.queued) break
    }
  }

  rt.renderFn = renderNow
  active = rt
  rt.rendering = true
  try {
    element = Component(props)
    flushEffects()
  } finally {
    active = null
    rt.rendering = false
  }
  while (rt.queued) renderNow()

  return {
    get element() {
      return element
    },
    get props() {
      return props
    },
    setProps(next: any) {
      props = next
      renderNow()
    },
    rerender() {
      renderNow()
    },
    /** Run an event handler then flush any state it caused. */
    act(fn: () => void) {
      fn()
      if (rt.queued) renderNow()
    },
    unmount() {
      for (const hook of rt.hooks) {
        if (hook && typeof hook.cleanup === 'function') hook.cleanup()
      }
    },
    hooks: rt.hooks,
  }
}

export function find(tree: any, predicate: (el: any) => boolean): any {
  if (tree === null || tree === undefined) return null
  if (Array.isArray(tree)) {
    for (const child of tree) {
      const hit = find(child, predicate)
      if (hit) return hit
    }
    return null
  }
  if (typeof tree !== 'object' || tree.$$typeof === undefined) return null
  if (predicate(tree)) return tree
  return find(tree.props?.children, predicate)
}

export function findAll(tree: any, predicate: (el: any) => boolean, out: any[] = []): any[] {
  if (tree === null || tree === undefined) return out
  if (Array.isArray(tree)) {
    for (const child of tree) findAll(child, predicate, out)
    return out
  }
  if (typeof tree !== 'object' || tree.$$typeof === undefined) return out
  if (predicate(tree)) out.push(tree)
  findAll(tree.props?.children, predicate, out)
  return out
}

/** Render the current element tree to static HTML (children must be hook-free or rendered via standard React). */
export function html(element: any) {
  return ReactDOMServer.renderToStaticMarkup(element)
}
