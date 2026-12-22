---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-156：enforceL1FetchCaps 的 Date.UTC 把四位低年份 asOf 判无效，所有 L1 候选被丢弃（BUG-022 邻接）

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-31 日期边界：asOf=0099-01-02（dates.parseIsoDate 合法）走 enforceL1FetchCaps。

## 症状

enforceL1FetchCaps 用 Date.UTC 解析基准日：四位低年份 asOf（如 0099-01-02，dates.parseIsoDate 认为是合法日期）经 Date.UTC(99,...) 被映射到 1999 年，结果被判「基准日期无效」，所有 L1 候选被丢弃。

## 分诊与授权

- 严重级：P2 — 合法低年份日期被错判无效（BUG-022 邻接）。
- 表面 / 边界：engine（connector-mapping.ts enforceL1FetchCaps）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-parsing/repro-l1caps-low-year.ts`（exit 1 = 缺陷复现）。

依据：docs/design/DATA-CONTRACT.md:61 日期严格 YYYY-MM-DD；:116 L1 拉取硬封顶对非法日期 fail-closed；dates.ts parseIsoDate("0099-01-02") 非 null。

## 根因（假设 → 已证）

已证 — Date.UTC 对 0..99 年自动加 1900，与 dates.ts 的 setUTCFullYear 口径不一致。

## 修法

parseUtcDayMs 用 setUTCFullYear 替代 Date.UTC（0..99 年被映射到 1900..1999）。

## 牵出的失败类

同 BUG-022「四位低年份日期」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（合法低年份 asOf 不被判无效）；修前 exit 1。
- 负控/邻接：真正的非法日期仍拒。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "tests/engine/data-contract-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-parsing/repro-l1caps-low-year.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-parsing/repro-l1caps-low-year.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/data-contract-edge.contract.test.ts"
  }
}
```
