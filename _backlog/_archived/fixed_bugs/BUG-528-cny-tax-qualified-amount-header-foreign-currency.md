---
status: 已修
severity: P1
opened: 2026-12-27
source: contract
---

# BUG-528：常见人民币表头「金额（含税）」被 classifyAmountHeader 判为 foreign-currency，阻断映射主路径

> 严重级别：P1｜发现：2026-12-27｜状态：已修

## 抓法

只读审计 connector-mapping.ts:352-359 括号 token 一律当币种；probe-header-tax 显示 金额（含税） foreign-currency、autoDraft amount null

## 症状

常见人民币表头「金额（含税）」「金额（不含税）」「金额（预估）」「金额（实际）」「金额（未税）」「金额（含税价）」被 `classifyAmountHeader` 判为 `foreign-currency`（外币或未识别币种）：

- `autoDraftColumnMapping` 的 `fields.amount.sourceColumn` 变 null（不映射）；
- 手写 mapping 的 `parseMappingJson` 直接 `ok:false`「金额列包含不支持的外币或未识别币种」→ 异构商机表映射主路径阻断；
- 对照：无括号的「含税金额」是 valid-unspecified、「金额 元 含税」是 valid-yuan、「金额（人民币）」valid-unspecified —— 括号里的税/口径限定词却被当币种。

## 复现

```sh
cd /Users/bowhead/ai_dsh_deals
node /tmp/deals-hunt2-data/probe-header-tax.ts
# 金额（含税） foreign-currency；金额（不含税） foreign-currency；金额（含税，元） foreign-currency
# 金额 元 含税 valid-yuan；含税金额 valid-unspecified；金额（人民币） valid-unspecified
# draft amount null
node --test /tmp/deals-hunt2-data/repro.test.ts   # P1-C fail
```

## 预期合同及出处

DATA-CONTRACT:114「…排除外币列（如 美元/欧元/日元/新加坡元/澳元/韩元 等）…」——含税不是币种；:59「金额以元为单位」。税/口径限定词应放行，至少与无括号「含税金额」同等处理。

## 根因定位

`connector-mapping.ts:352-359`：括号内每个 token 不在 `VALID_QUALIFIER_TOKEN_RE` 就 foreign-currency；`:423-427` autoDraft 随之不映射；`:667-670` parseMappingJson 拒载。缺少「含税/未税/不含税/预估/实际/年度」这类税/口径限定词与币种的区分。

## 去重

已修 BUG-128/209/246/245/361 都是外币漏判（false negative）；本条是反向误判（false positive）；archive 无对应卡。

## 修复判据

- 认可的税/口径限定词可与人民币、元、万元组合，不能改变单位推断；保留对未知 token、外币及不支持量级的 fail-closed。
- `classifyAmountHeader`、`autoDraftColumnMapping`、`parseMappingJson` 和 `dryRunMappingRows` 同时覆盖报告例、邻接变体及负控；万元值按整数分转换。

## 本次实施与熔断取证（待独立审查）

- 关联旧卡 BUG-128/209/246/361：外币误认人民币多次复发；BUG-245 则是量级误判。不可把未知括号词一律放行，否则重开 P0 外币/倍率漏洞。
- 被证伪的前提：括号里每个 token 都是币种或量级。实测「金额（含税）」被拒，而不带括号的「含税金额」可读；独立处理有限个明确的非金额语义 token，并将其从单位推断输入中剔除，未知 token 仍拒绝。此为分类边界的 L1 分离，不改接口或币种兜底合同。
- 同命令 `node --test tests/engine/amount-header-qualifiers.contract.test.ts`：旧实现 exit 1，实际 `foreign-currency`、期望 `valid-unspecified`；实现后 exit 0，2/2 通过。第一次实现后发现测试中无单位元金额 `120` 会触发既有 10,000× 量级守卫，故将正例改用 `1200000` 元（万元例保留 `120`），再复跑同命令通过；红阶段首个分类断言与负控未变。
- 扩展回归 `node --test tests/engine/amount-header-qualifiers.contract.test.ts tests/engine/connector-mapping.contract.test.ts tests/engine/l1-architecture-guards.contract.test.ts`：exit 0，20/20 通过，涵盖既有外币、量级守卫。
- 当前仅测试引擎行为；未跑全仓构建、`pnpm check`、真实 DSH、页面和业务数据；尚未独立审查，卡保持排查中，不代表已修或可归档。

## 独立审查后补救（待复审）

- 审查发现「金额（含税，万元，元）」被判为 `valid-wan`；补救前运行 `node --test tests/engine/amount-header-qualifiers.contract.test.ts`，exit 1，第三项报告该表头实际 `valid-wan`。原先以万元优先取代冲突判定的前提不成立。
- 分类器先汇总内外所有明确元/万元声明，区分完整「万元」与独立「元」：两种声明并存即 `unsupported-scale`，币种/未知 token 的现有拒绝不放宽。新增正反顺序、多括号、括号内外、英文单位、外币及不支持量级的边界负控和一致单位正控。
- 同命令补救后 exit 0，3/3 通过；扩展回归 `node --test tests/engine/amount-header-qualifiers.contract.test.ts tests/engine/connector-mapping.contract.test.ts tests/engine/l1-architecture-guards.contract.test.ts` exit 0，21/21。以上只验证引擎，未替代独立复审与全仓检查。

## 根因

税与估算限定词和币种、金额量级共用一套判别，合法口径被当成未知币种；同时原实现未检测元与万元的矛盾声明。

## 牵出的失败类

`unit-currency-and-scale-guard`：历史 BUG-128/209/246/361 与 BUG-245 说明币种、量级的双向误判均需统一安全边界，详见上方熔断取证。

## 修法

分类时分别处理已知中性口径与币种、量级；未知词、外币以及互相矛盾的单位依旧拒绝，不扩大对外 schema。

授权：用户要求本轮缺陷修理；恢复现有人民币映射与未知单位拒绝合同，不更改门禁或公共 schema。

去向：none

## 修复落地

审查：通过 — review-mapping，2026-12-27；首轮发现单位冲突 P1 后补红修复，复审实跑 21/21 和 17 组单位变体，无其他已证实问题。

全仓 `pnpm check`、真实 DSH 和页面尚待本波次验证；未验证真实业务数据。

```json fix-evidence
{
  "changes": ["packages/dsh-deals-butler/src/engine/connector-mapping.ts", "tests/engine/amount-header-qualifiers.contract.test.ts"],
  "red": { "command": "node --test tests/engine/amount-header-qualifiers.contract.test.ts", "exit": 1, "output": "原实现将金额（含税）判为 foreign-currency；审查补例暴露元与万元冲突被接受" },
  "green": { "command": "node --test tests/engine/amount-header-qualifiers.contract.test.ts", "exit": 0, "output": "3 passed" },
  "guard": { "path": "tests/engine/amount-header-qualifiers.contract.test.ts" },
  "mistakeClass": "unit-currency-and-scale-guard",
  "leverageLayer": "L1",
  "premiseFalsified": "括号内容均为币种或量级以及万元总可优先的两个前提分别被含税正例和元万元冲突红例证伪；分类统一保留冲突状态。"
}
```
