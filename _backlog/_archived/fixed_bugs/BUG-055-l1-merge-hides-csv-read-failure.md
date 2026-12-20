---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-055：L1 合并把读取失败的 CSV 信号表覆盖成“没有 CSV 信号表”，吞掉真实缺列原因

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 属性/蜕变/边界对拍：销售/信号.csv 存在但缺必需列时，信号表 unknown 应说明该 CSV 表读取失败的原因（缺少必需列：商机ID、日期、类型、来源文件、定位、原文摘录），L1 仅补充关键词信号；不能在 unknowns 里谎称“没有 CSV 信号表”。用独立脚本跑 runtime/hunt/engine-math-quote/repro/07-l1-merge-hides-csv-read-failure.ts（exit 1 复现）

## 症状

runHealth 的 unknowns 出现“信号表：没有 CSV 信号表；M2 信号来自 L1 本地导出的关键词提取”。真实原因只在 sources.skipped 里（loadTable 报 缺少必需列：…），unknowns 没有它；mergeL1Table 把 signals.status 从 error 改成 read、file 改成 原始资料/L1。

预期：销售/信号.csv 存在但缺必需列时，信号表 unknown 应说明该 CSV 表读取失败的原因（缺少必需列：商机ID、日期、类型、来源文件、定位、原文摘录），L1 仅补充关键词信号；不能在 unknowns 里谎称“没有 CSV 信号表”。

## 分诊与授权

- 严重级：P2 — 需要 CSV 信号表读取失败且同时存在有效 L1 文件；输出仍保留 sources.skipped 的原始原因，风险结论也按 L1 关键词列明假设，主要是 unknown 归因错误与可读性/口径问题，P2。
- 表面 / 边界：数据合同 / 引擎算术与判断 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-math-quote/repro/07-l1-merge-hides-csv-read-failure.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#输入格式（L40：“必需列缺失时整表记为跳过，而不是用空值凑数”）；#l1-本地只读导出（L102：“只有 L1、没有 CSV 信号/互动态表时”才写无 CSV 表的话语）；#证据、来源与未知（L238）

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/health.ts:14-22（mergeL1Table 无条件 status:'read' 并把 file 设为 L1_DIR，丢弃 base 的 reason）；health.ts:478-486、508-520（只在 !baseSignalsRead 时追加“没有 CSV 信号表”unknown）

实测。同类：CSV 互动态.csv 读取失败 + L1 交互也会被同样掩盖。BUG-002 是“坏信号行不降级”，本卡是“表级读取失败被改写为不存在”，不同。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同的不变量修实现（不要按单例补），并补邻接边界回归。

## 修复判据

- 复现命令 exit 0；预期：销售/信号.csv 存在但缺必需列时，信号表 unknown 应说明该 CSV 表读取失败的原因（缺少必需列：商机ID、日期、类型、来源文件、定位、原文摘录），L1 仅补充关键词信号；不能在 unknowns 里谎称“没有 CSV 信号表”。
- 邻接与负控不回归；补永久守卫。

## 复现文件

- [07-l1-merge-hides-csv-read-failure.ts](../../../tests/repro/BUG-055/07-l1-merge-hides-csv-read-failure.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/health.ts",
    "tests/engine/hunt-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-055\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-055"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-055\" tests/engine/hunt-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-fixes.contract.test.ts"
  }
}
```
