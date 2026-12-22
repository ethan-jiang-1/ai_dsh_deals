---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-142：deals_scan 的 l1Caps 基准日永远是今天（工具无 asOf），与 deals_health(asOf=...) 的 L1 封顶口径不一致

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 跨工具对拍：同一 asOf=2026-12-18 的 l1Caps 数据，比 deals_scan 与 deals_health 的 L1 已读清单；scan 工具 schema 无 asOf、调用 runScan(root) 不传 options。

## 症状

`deals_scan` 的 l1Caps 基准日永远是今天：deals_scan 工具 schema 没有 asOf 参数，tooling.ts:349 也 `return runScan(root)` 不传 options，`scan.ts:20` 的 `normalizeAsOf(options.asOf)` 退到 todayIso()。同一数据（asOf=2026-12-18、l1Caps maxDays=30）下：`deals_health(asOf=2026-12-18)` 读到 1 份 2026-11-20 的 L1 文档，`deals_scan` 按今天 2026-12-22 以「超出近 30 天窗口」剔成 0 份。

## 分诊与授权

- 严重级：P1 — 同 BUG-104 的跨工具 L1 封顶口径相反：数据可用性结论不一致（scan 说没有，health 却用了它）。
- 表面 / 边界：tools（deals_scan → engine/scan.ts → loadL1Sources）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-analysis/repro-scan-l1caps-asof.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:114「scan.ts 与 health.ts 通过 loadHybridIntakeConfig() 读取 … l1Caps 并传入 loadL1Sources()」；tests/engine/connector-phase-b1.contract.test.ts:262 BUG-104「runScan honours ... l1Caps exactly like runHealth」；tooling.ts:349 只 `runScan(root)` 且 deals_scan allowed 只有 ['dataDir']。

## 根因（假设 → 已证）

已证 — BUG-104 给 runScan 加了 options.asOf，但 deals_scan 工具 schema 没加 asOf 且调用点不传 options → 默认今天。

## 修法

deals_scan 新增可选 asOf（schema+allowed），调用 runScan(root,{asOf})；repro 调用同步改为 {asOf: healthAsOf}，L1 封顶窗口与 deals_health 对齐。

## 牵出的失败类

同 BUG-104「l1Caps 基准日」失败类（第 2 次，health 修了 scan 没接）。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（同一 asOf 下 scan 与 health 的 L1 已读/跳过一致）；修前 exit 1。
- 负控/邻接：不传 asOf 仍默认今天；l1Caps 窗口边界不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "tests/helpers/hunt2/engine-analysis/repro-scan-l1caps-asof.ts",
    "tests/engine/analysis-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-analysis/repro-scan-l1caps-asof.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-analysis/repro-scan-l1caps-asof.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/analysis-edge.contract.test.ts"
  }
}
```
