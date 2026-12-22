---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-136：L1 frontmatter 带引号空白日期原样透传：未来接触通过 date <= asOf 字符串比较，停滞风险从待核实变「未见异常」

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

RE-31 词法边界：L1 frontmatter date 引号内加空格，走 runHealth 看 stagnation 与 detail；对比 parseIsoDate 的 trim 接受与字符串比较。

## 症状

L1 frontmatter `date: " 2099-01-01 "`（YAML 引号内带空格）通过 `parseIsoDate`（会 trim）但原样写入 interaction/signal 的 `date` 字段；`health.ts` 用字符串比较 `date <= asOf`。以 asOf=2026-12-17 评估时 `" 2099-01-01 " <= "2026-12-17"` 为真，未来接触成为「最近一次实质接触」；`daysBetween` 为负，`days > threshold` 为假，于是 OPP-A 的 stagnation 从「待核实」变成「未见异常」，detail 显示「距 2026-12-17 已 -26313 天（阈值 21 天）」。

## 分诊与授权

- 严重级：P1 — 判断面假绿：一个有真实原文证据的停滞商机被结论为「未见异常」并显示负数天数；默认未配置 l1Caps 时即可触发。
- 表面 / 边界：engine（l1.ts parseExport → health.ts evaluateStagnation）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/engine-parsing/repro-l1-date-whitespace.ts`（exit 1 = 缺陷复现）。

合同依据：docs/design/DATA-CONTRACT.md:61「日期严格用 YYYY-MM-DD」；:93 无日期/非法整份进跳过；:209 停滞规则；docs/design/EVIDENCE.md:67-68。

代码：l1.ts parseExport 用 `parseIsoDate(date)` 校验（会 trim）却把未 trim 的 date 原样写进 interaction/signal；health.ts:73、154、182 用字符串 `date <= asOf`（不是 dateMs <= asOfMs）。

## 根因（假设 → 已证）

已证 — 校验按 trim 后通过、值却按未 trim 字符串比较（`" 2099-01-01 " <= "2026-12-17"` 为真）；未来接触被当 latest。

## 修法

L1 parseExport 校验通过后把 date trim 为规范 YYYY-MM-DD，health 的日期窗口改用 dateMs 比较。

## 牵出的失败类

同「日期字符串比较 vs 解析后的毫秒比较」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（该 L1 或整份跳过，或北京时间严格规范化后仍不当 future；stagnation 应为「待核实」）；修前 exit 1。
- 负控/邻接：真·未来日期不得当 latest；普通 yyyy-mm-dd 行为不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "packages/dsh-deals-butler/src/engine/health.ts",
    "tests/engine/data-contract-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/engine-parsing/repro-l1-date-whitespace.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/engine-parsing/repro-l1-date-whitespace.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/data-contract-edge.contract.test.ts"
  }
}
```
