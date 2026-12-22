/**
 * Repro: tests/helpers/client-hooks.ts 的 mount() 号称支持 useEffect，但首次渲染的新
 * effect hook slot 先被写成 { deps, cleanup } 再调用 depsChanged(hook.deps, deps)：
 * 同一个 deps 数组引用 → false → create() 永远不在挂载时执行。deps 为 [] 的 effect
 * 连 rerender 也永不执行。
 *
 * 影响：所有用 mount() 驱动组件、期待初始 useEffect 的 client 状态测试实际什么都没测；
 * 本轮的 ConfigHub 草稿丢失去挖时最初也踩到这一点（必须用 effect-hooks.ts 修正副本）。
 * 契约：client-hooks.ts:64-66 docstring「useEffect」+ mount() 的 hooks runtime。
 * 缺陷在时 exit 1（AssertionError）。
 */
import assert from 'node:assert/strict'
import { mount, hookReact } from '../../../../tests/helpers/client-hooks.ts'

let runs = 0
function Probe() {
  hookReact.useEffect(() => { runs += 1 }, [])
  return null
}
const root = mount(Probe, {})
root.rerender()
assert.equal(runs, 1,
  `client-hooks mount() ran a [] useEffect ${runs} times on mount+rerender (expected 1): a fresh effect slot gets deps assigned before depsChanged so it can never fire`)
console.log('OK: mount() runs a [] useEffect after mount')
