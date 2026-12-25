---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-361：classifyAmountHeader 仍把澳大利亚元/加拿大元/美圆/日圆/韩圆/英磅当人民币：unit=yuan 静默错金额

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane F：对 6 个常见外币中文全名/异体表头调 classifyAmountHeader 与 autoDraftColumnMapping，得 valid-yuan/valid-unspecified + unit=yuan；同 BUG-128/209/246 失败类第 4 次新实例

## 症状

新 `classifyAmountHeader` 号称 strict CNY allowlist，但常见外币中文全名/异体仍被当人民币：`金额 澳大利亚元` / `金额 加拿大元` → `valid-yuan`；`金额 美圆` / `金额 日圆` / `金额 韩圆` / `金额 英磅` → `valid-unspecified`。`autoDraftColumnMapping` 把该列映射为 amount、`unit: 'yuan'`，静默按 CNY 读入（7×/100× 错金额）。`connector-mapping.ts:266` 的中文黑名单缺这些词，`:307-356` 的「allowlist」只对括号内做白名单，括号外中文不拒绝。合同 DATA-CONTRACT.md:113 要求排除外币列。

## 分诊与授权

- 严重级：P1 — 外币金额列被当人民币读入，核心金额错（7×/100×），且是同一失败类第 4 次新实例（BUG-128/209/246 旧卡；BUG-246 修法已明确要求改白名单，本轮新 classifier 仍用黑名单）。旧卡未列这些表头。
- 表面 / 边界：`engine/connector-mapping.ts` classifyAmountHeader / ② 行为（映射）
- DSH 不变量：单位守卫 10000× 同源；外币必须排除
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-f/repro-f3-classifier-foreign-alias.ts`（6 例）
边界：`connector-mapping.ts:266`（中文黑名单漏项）、`:307-356`（allowlist 仅括号内）— 实际输出：

```text
"金额 澳大利亚元" -> kind=valid-yuan autoDraft.amount="金额 澳大利亚元" unit=yuan
"金额 加拿大元" -> kind=valid-yuan autoDraft.amount="金额 加拿大元" unit=yuan
"金额 美圆" -> kind=valid-unspecified autoDraft.amount="金额 美圆" unit=yuan
"金额 日圆" -> kind=valid-unspecified autoDraft.amount="金额 日圆" unit=yuan
"金额 韩圆" -> kind=valid-unspecified autoDraft.amount="金额 韩圆" unit=yuan
"金额 英磅" -> kind=valid-unspecified autoDraft.amount="金额 英磅" unit=yuan
BUG REPRODUCED: foreign-currency headers are accepted as CNY
```

期望：这些外币表头应被拒/排除（kind 不为 valid-yuan，autoDraft 不映射为 yuan）。

## 根因（假设 → 已证）

`classifyAmountHeader` 的中文外币 denylist 缺 澳大利亚元/加拿大元/美圆/日圆/韩圆/英磅；括号外中文不走 allowlist。与 BUG-128/209/246 同失败类（外币黑名单遗漏）新实例。

## 牵出的失败类

外币表头 denylist 仍不断遗漏（foreign-currency denylist recurring）｜处置：本轮仅建卡（BUG-128/209/246 同族，本轮第 4 次）。
