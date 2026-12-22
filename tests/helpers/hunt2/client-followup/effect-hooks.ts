/**
 * Local-only copy of tests/helpers/client-hooks.ts mount() for repro scripts.
 * tests/helpers/client-hooks.ts initialises a brand-new effect slot with the
 * current deps array and only then compares it, so `depsChanged` is false and
 * an effect NEVER runs on mount (and a [] effect never runs at all).
 * This copy keeps the same minimal hook runtime but runs new effects.
 */
import React from 'react'

type Slot = any
let active: any = null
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
const hooks: any = {
  useState(initial: any) {
    const rt = active
    const i = rt.cursor++
    if (rt.hooks.length <= i) rt.hooks[i] = { state: typeof initial === 'function' ? initial() : initial }
    const slot = rt.hooks[i]
    const setState = (next: any) => {
      const value = typeof next === 'function' ? next(slot.state) : next
      if (!Object.is(value, slot.state)) {
        slot.state = value
        rt.queued = true
        if (rt.rendering) return
        rt.renderFn()
      }
    }
    return [slot.state, setState]
  },
  useRef(initial: any) {
    const rt = active
    const i = rt.cursor++
    if (rt.hooks.length <= i) rt.hooks[i] = { ref: { current: initial } }
    return rt.hooks[i].ref
  },
  useMemo(factory: any, deps: any) {
    const rt = active
    const i = rt.cursor++
    if (rt.hooks.length <= i || depsChanged(rt.hooks[i].deps, deps)) {
      rt.hooks[i] = { value: factory(), deps }
    }
    return rt.hooks[i].value
  },
  useCallback(fn: any, deps: any) {
    return hooks.useMemo(() => fn, deps)
  },
  useEffect(create: any, deps: any) {
    const rt = active
    const i = rt.cursor++
    rt.effects.push({ index: i, create, deps, first: true })
    return undefined
  },
}
export function mount(Component: any, initialProps: any) {
  const rt: any = new RuntimeLike()
  let props = initialProps
  let element: any = null
  let guard = 0
  const flushEffects = () => {
    const pending = rt.effects
    rt.effects = []
    for (const { index, create, deps } of pending) {
      const fresh = rt.hooks[index] === undefined || !('deps' in rt.hooks[index])
      if (rt.hooks[index] === undefined) rt.hooks[index] = { cleanup: undefined }
      const hook = rt.hooks[index]
      if (fresh || depsChanged(hook.deps, deps)) {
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
    get element() { return element },
    get props() { return props },
    setProps(next: any) { props = next; renderNow() },
    rerender() { renderNow() },
    act(fn: () => void) { fn(); if (rt.queued) renderNow() },
    unmount() { for (const hook of rt.hooks) if (hook && typeof hook.cleanup === 'function') hook.cleanup() },
    hooks: rt.hooks,
  }
}
export const hookReact: any = {
  ...React,
  ...hooks,
  useState: hooks.useState,
  useRef: hooks.useRef,
  useMemo: hooks.useMemo,
  useCallback: hooks.useCallback,
  useEffect: hooks.useEffect,
}
