---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-031：xlsx 百分比先舍入到 6 位小数再换算基点（双重舍入）：0.0950499999 读成 9.51% 而非 9.50%

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 差分：同一比例值分别走 xlsx 百分比样式与 CSV 文本 parsePercentToBps 对拍；xlsx 先 parseScaledDecimal(…,6) 再换算 bps，产生双重舍入 950 vs 951

## 症状

`percentFromNumber` 先 parseScaledDecimal(raw, 6) 得到 95050，再 mulDivRound(95050,1,100) 得到 951，输出 9.51%；同一比例从 csv 读取得到 950，xlsx 路径得到 951。

预期：原始值 0.0950499999 = 9.50499999% = 950.499999 bp，按 half away from zero 一次舍入应为 950 bp，即 9.50%；同值 CSV 文本 9.50499999% 的 parsePercentToBps 确实得到 950。

## 分诊与授权

- 严重级：P2 — 同一合法比例的 CSV 与 xlsx 读取路径差 1 bp，舍入口径不一致；百分比可能进入报价判定与阈值边界，1 bp 足以翻转边界，且无告警。P2。
- 表面 / 边界：数据合同 / 引擎数据读取与解析 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-parsers/repros/02-xlsx-percent-double-rounding.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#值的写法 (L55–L56: 多余小数按四舍五入；比例换算整数基点)；#同名-xlsx-工作簿 (L69: 常见百分比数字格式)

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/xlsx.ts:308-315

CSV↔xlsx 差分/变形检查发现。Excel 公式结果常带多于 6 位小数，当前中间舍入不是合同中的唯一半进舍入。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫。

## 修法

百分比换算只做一次 half-away-from-zero 舍入到 bps：直接把原始十进制字符串/数转换成 bps（或保留足够精确的分子再用 BigInt 一次舍入），不要先 parseScaledDecimal(…,6) 再除 100；用同一值的 CSV 路径作为差分 oracle。

## 修复判据

- 复现命令 exit 0，且原始值 0.0950499999 = 9.50499999% = 950.499999 bp，按 half away from zero 一次舍入应为 950 bp，即 9.50%；同值 CSV 文本 9.50499999% 的 parsePercentToBps 确实得到 950。
- 负控：相邻合法写法/旧行为不回归；补永久守卫（见修法）。

## 复现文件

- [02-xlsx-percent-double-rounding.ts](../../../tests/repro/BUG-031/02-xlsx-percent-double-rounding.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/xlsx.ts",
    "packages/dsh-deals-butler/src/engine/money.ts",
    "tests/engine/hunt-parser-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-031\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-031"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-031\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-parser-fixes.contract.test.ts"
  }
}
```
