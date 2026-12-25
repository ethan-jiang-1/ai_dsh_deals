---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-361：classifyAmountHeader 仍把澳大利亚元/加拿大元/美圆/日圆/韩圆/英磅当人民币：unit=yuan 静默错金额

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane F：对 6 个常见外币中文全名/异体表头调 classifyAmountHeader 与 autoDraftColumnMapping，得 valid-yuan/valid-unspecified + unit=yuan；同 BUG-128/209/246 失败类第 4 次新实例

## 症状

新 `classifyAmountHeader` 号称 strict CNY allowlist，但常见外币中文全名/异体仍被当人民币：`金额 澳大利亚元` / `金额 加拿大元` → `valid-yuan`；`金额 美圆` / `金额 日圆` / `金额 韩圆` / `金额 英磅` → `valid-unspecified`。`autoDraftColumnMapping` 把该列映射为 amount、`unit: 'yuan'`，静默按 CNY 读入（7×/100× 错金额）。`connector-mapping.ts:266` 的中文黑名单缺这些词，`:307-356` 的「allowlist」只对括号内做白名单，括号外中文不拒绝。合同 DATA-CONTRACT.md:113 要求排除外币列。

## 分诊与授权

- 严重级：P1 — 外币金额列被当人民币读入，核心金额错（7×/100×），且是同一失败类第 4 次新实例（BUG-128/209/246 旧卡；BUG-246 修法已明确要求改白名单，本轮新 classifier 仍用黑名单）。旧卡未列这些表头。
- 表面 / 边界：`engine/connector-mapping.ts` classifyAmountHeader / ② 行为（映射）
- DSH 不变量：单位守卫 10000× 同源；外币必须排除
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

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

## 修法

classifyAmountHeader 增加通用中文币种词守卫：outer 中任意中文 token 以 元/圆/币/幣/磅/镑 结尾（人民币/万元 除外）即 foreign-currency；再从 `Intl.DisplayNames(zh-CN)` 的整套 ISO 币种中文名派生 2–4 字后缀（402 个，覆盖 努尔特鲁姆/科朗/纳克法/达拉西/古德/格里夫纳/盾 等），遇到未收录的从零枚举失败类不再手工翻名单；显式后缀表补 法郎/先令/第纳尔/瑞尔/…/盾/铢 等别名并用 {0,8} 前缀覆盖短名；同时允许 万元人民币 合法限定符。

## 修复判据

澳大利亚元/加拿大元/美圆/日圆/韩圆/英磅 → foreign-currency 且 autoDraft amount null；金额（万元）/（元）/（人民币元）/金额 人民币、金额（万元人民币）仍合法；reviewer 追加 60 个常见外币名全部拒（still accepted 0）。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-c1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch C1（三轮：首轮 4 P1+2 P2 → 修 → 复审 2 P1 → 修 → PASS；收尾修 1 P2 Intl trim）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "tests/engine/connector-mapping.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-361' tests/engine/connector-mapping.contract.test.ts",
    "exit": 1,
    "output": "BUG-361 新回归断言在 76fbb79 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-361' tests/engine/connector-mapping.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/connector-mapping.contract.test.ts"
  },
  "mistakeClass": "foreign-currency-denylist-gap",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时数值/校验/分支行为断言；无编译期类型或集中门禁可直接捕获"
}
```
