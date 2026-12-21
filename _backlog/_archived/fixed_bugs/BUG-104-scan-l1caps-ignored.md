---
status: 已修
severity: P1
opened: 2026-12-21
source: contract
---

# BUG-104：deals_scan 没把 数据源映射.json 的 l1Caps 传给 loadL1Sources，与 deals_health 的 L1 封顶口径相反

> 严重级别：P1｜发现：2026-12-21｜状态：已修

## 抓法

RE-51 一份数据多 Runner 对拍（scan.ts vs health.ts 同入口读同一 L1 数据）：设 l1Caps.maxDays=30，health 丢掉 78 天前旧件，scan 仍把它算作已读。

## 症状

造含 2026-12-17 新件 + 2026-10-01 旧件的 L1 目录并设 `l1Caps:{maxDays:30}`：`runHealth(root,{asOf:'2026-12-18'})` → l1 read=1，旧件进 skipped「L1 拉取封顶跳过：超出近 30 天窗口」；`runScan(root)` → l1.read=2、l1.skipped=0，filesRead 里仍是 2026-10-01 旧件（`health.sources.skipped` 有封顶条目，scan 无）。两个工具对同一数据目录的可用性/已读口径自相矛盾，scan 的 ready.risk 也可能只靠被封顶的 L1 才成立。

## 分诊与授权

- 严重级：P1 — 同目录两入口（deals_scan vs deals_health）对已读 L1 的计数与封顶相反，模型会基于 scan 的旧件下判断。
- 表面 / 边界：engine scan.ts ↔ health.ts / ② 行为（runScan/runHealth 直接调用）
- DSH 不变量：同一事实单一 owner
- 触及面：none（只报告）
- 授权：用户 2026-12-22 明确要求「bug都得修啊」→ 本轮授权修复（含 P0）；只报不修阶段结束。

## 复现

复现状态：稳定 — `cd /Users/bowhead/ai_dsh_deals && node tests/repro/BUG-104/repro-scan-drops-l1caps.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:114「…`scan.ts` 与 `health.ts` 通过 `loadHybridIntakeConfig()` 读取 `<rootDir>/数据源映射.json` 中可选的 `aliases` 与 `l1Caps` 并传入 `loadL1Sources()`；未配置 `l1Caps` 时保持既有本地 L1 行为不变。」

代码：packages/dsh-deals-butler/src/engine/scan.ts:19-22 只展开 hybrid.aliases，无 caps；对照 health.ts:489-493 的 `caps: { asOf, ...hybrid.l1Caps }`；connector-mapping.ts:506 enforceL1FetchCaps。

## 根因（假设 → 待证）

runScan 的 loadL1Sources options 只加了 aliases，漏加 caps（它也没有 asOf 参数，需给 runScan 一个可归一 asOf 或至少用 today）。

## 修法

runScan(rootDir, options) 新增可选 asOf（normalizeAsOf(options.asOf)，默认今天），并在 loadHybridIntakeConfig 返回 l1Caps 时传 caps: { asOf, ...hybrid.l1Caps } 给 loadL1Sources，与 runHealth 同一封顶口径。

## 牵出的失败类

同机制第 1 次｜仅报告。

## 修复判据（待修）

- 复现命令 exit 0（契约行为成立）；同一判据在修前 exit 1。
- 邻接变体与负控不回归；补同一表面的永久守卫（本轮不修，不写守卫）。

## 复现文件

- [repro-scan-l1caps-ignored.ts](../../../tests/repro/BUG-104/repro-scan-l1caps-ignored.ts)

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与全量门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/scan.ts",
    "tests/engine/connector-phase-b1.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-104' tests/engine/connector-phase-b1.contract.test.ts",
    "exit": 1,
    "output": "AssertionError: scan must drop the >30d L1 file like health"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-104' tests/engine/connector-phase-b1.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/connector-phase-b1.contract.test.ts"
  }
}
```
