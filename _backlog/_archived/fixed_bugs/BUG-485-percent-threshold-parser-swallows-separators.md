---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-485：百分数阈值解析吞内部空格/逗号/%，"1 2"→1200、"1,5"→1500 静默合法

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

probe-threshold 调 parseThresholdInputDisplay：1 2=>1200、1,5=>1500、1 . 2=>120、5%%=>500

## 症状

V9 新的百分数阈值输入复用了宽松的 `parsePercentInputToBps`：`replace(/[,，\s%]/g,'')` 把内部空格/逗号/% 全部吞掉再解析，非法格式静默成为合法阈值：`"1 2"` → 1200（12% 合法保存）、`"1,5"` → 1500（不是 1.5%）、`"1 . 2"` → 120（1.2%）、`"5%%"` → 500。没有 validation 提示，保存即生效。

## 复现

```sh
node /tmp/deals-hunt-client-ui/probe-threshold.mts
# "1 2" => 1200
# "1,5" => 1500
# "1 . 2" => 120
# "5%" => 500
# "12.345" => null（这些正常）
```

## 预期合同及出处

V9 issue:55/AC-4:71「百分数输入严格走 parsePercentInputToBps（拒浮点漂移与超界）；% 输入 12/18/30 → 整数 bps」；阈值输入应拒绝格式错误，不能把 “1 2” 误读为 12% 保存。

## 根因（已证）

`quote-core.ts:410-412` 的宽松 normalizer；`archetype-hub-view.ts:242-252 parseThresholdInputDisplay` 直接复用它作为 V9 阈值入口。

## 去重

无同题归档卡。


## 修法

`parsePercentInputToBps` 仅接受可选的末尾一个 `%`（及首尾空白）与 `^\d+(\.\d{1,2})?$`；内部空白/逗号/重复 % 一律 fail，`parseThresholdInputDisplay` 复用后自动拒绝这些阈值输入。审查 P2-4 同族：quote-core 另 4 个 parser 也复用 `normalizeGroupedDecimalText`，不再吞内部空格/错位逗号。

## 牵出的失败类

同机制再次发生｜mistakeClass: money-arithmetic-and-coercion｜处置：L1 类修——百分比阈值入口共用严格 parser，不再删字符后解析。

## 修复判据

parseThresholdInputDisplay("1 2"/"1,5"/"1 . 2"/"5%%", bps) 全 null；12/18/30 与 12.5 仍合法；原 485 knownBug 转正。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：485 knownBug 转普通 test 后通过，client 文件 5 pass（含 484/480/482 仍 XFAIL）；pnpm test 1074/1074。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/quote-core.ts",
    "tests/client/e2e-hunt-known-bugs.client.test.ts",
    "tests/engine/quote-core.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/e2e-hunt-known-bugs.client.test.ts",
    "exit": 1,
    "output": "旧 parseThresholdInputDisplay(\"1 2\") → 1200、1,5 → 1500、1 . 2 → 120、5%% → 500"
  },
  "green": {
    "command": "node --test tests/client/e2e-hunt-known-bugs.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/e2e-hunt-known-bugs.client.test.ts"
  },
  "mistakeClass": "money-arithmetic-and-coercion",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 parsePercentInputToBps 的宽松 strip 能容错用户输入；实测 \"1 2\"→1200、\"1,5\"→1500、\"1 . 2\"→120、\"5%%\"→500 静默合法，已改为严格格式校验。"
}
```
