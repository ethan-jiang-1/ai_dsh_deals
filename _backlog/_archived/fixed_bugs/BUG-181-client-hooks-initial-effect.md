---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-181：tests/helpers/client-hooks.ts 的 mount() 首次挂载永不执行 useEffect（[] effect 也永远不跑），状态机测试静默失效

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

run makeMount：mount(Probe) 的 useEffect([], ...) 计数 0（应 1），见 client-hooks.ts flushEffects 的 deps 先写后比。

## 症状

tests/helpers/client-hooks.ts 的 mount() 首次挂载永不执行 useEffect（[] effect 也永远不跑）：mount(Probe)+rerender 后 runs === 0（正常应为 1）——依赖 mount() 初始 effect 的 client 状态机测试其实什么也没断言到。

## 分诊与授权

- 严重级：P2（toolchain）— 不影响运行时用户，但这是 3.0 状态机测试协议使用的底座；依赖初始 effect 的回归测试会静默通过。
- 表面 / 边界：toolchain（tests/helpers/client-hooks.ts）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/client-followup/repro-client-hooks-initial-effect.ts`（exit 1 = 缺陷复现）。

依据：client-hooks.ts:34-66 自述 hooks runtime 支持 useEffect；正常 React 在 mount 后执行 effect 一次。本轮 C 的复现需改用一个修正副本 effect-hooks.ts 才能挂载 Home 的 load 效果。

## 根因（假设 → 已证）

已证 — flushEffects 中新建 slot 时先写入 { deps, cleanup } 再 depsChanged(hook.deps, deps)：同一 deps 数组引用 → 永远 false → create() 不执行。

## 修法

flushEffects 新建 effect slot 时只写 {cleanup: undefined}（不预先写 deps），使 depsChanged 首次为 true、mount effect 跑一次。

## 牵出的失败类

同「状态机测试底座初始 effect 被吞」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（mount 后 [] effect 跑 1 次、rerender 不再跑）；修前 exit 1。
- 负控/邻接：deps 变化时的 effect 行为仍正确。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "tests/helpers/client-hooks.ts",
    "tests/client/client-state-edge.client.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/client-followup/repro-client-hooks-initial-effect.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/client-followup/repro-client-hooks-initial-effect.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/client-state-edge.client.test.ts"
  }
}
```
