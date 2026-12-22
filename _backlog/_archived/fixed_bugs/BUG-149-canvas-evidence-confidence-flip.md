---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-149：8KiB 预算把唯一 verified 证据也裁掉：hydrate 后客户端 confidence 已证实→推断

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 跨出口：70 role 输入序列化 8KiB 后 hydrate/evaluate，与 host confidence 对拍。

## 症状

8 KiB 预算把唯一 verified 证据也裁掉：70 个 time-material roles 的合法输入生成 7895 字节 meta，truncated.evidence=1、evidenceRefs=0、input 仍在；host/meta.confidence=已证实，但 hydrateCanvasInput 后用 evaluateDealEconomics 重算 confidence=推断（unknowns=0，evidence=[]）。同一次 tool result 的徽标与宿主 confidence 相反。

## 分诊与授权

- 严重级：P2 — 只翻 confidence（不翻 verdict），但同页徽标与宿主冲突，是 BUG-094 同根残余。
- 表面 / 边界：engine（deal-canvas-core.ts serializeBoundedCanvasMeta）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-economics/repro-canvas-evidence-confidence-flip.ts`（exit 1 = 缺陷复现）。

依据：docs/design/ARCHITECTURE.md「同一 owner」；BUG-094 的要求是 hydrate 重算与 host 同 verdict/confidence。

## 根因（假设 → 已证）

已证 — deal-canvas-core.ts:224-228 的 evidence 裁剪循环 over 时一路 slice 到 0（先 sort verified 只保证先保留，没有「至少留一条 verified」的 break）。

## 修法

8KiB 裁剪不再丢最后一条 verified evidence；超预算时二分缩短 evidence excerpt（保住 input 与 confidence），hydrate 重算 confidence 与 host 一致。

## 牵出的失败类

同 BUG-094「8KiB 有界裁剪翻转语义」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（hydrate 重算的 confidence 与 host 一致）；修前 exit 1。
- 负控/邻接：verdict 不回归；100-role 的 BUG-096 用例仍过。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/deal-canvas-core.ts",
    "tests/engine/deal-economics-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-economics/repro-canvas-evidence-confidence-flip.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-economics/repro-canvas-evidence-confidence-flip.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/deal-economics-edge.contract.test.ts"
  }
}
```
