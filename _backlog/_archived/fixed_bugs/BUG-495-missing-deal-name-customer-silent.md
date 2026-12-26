---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-495：商机表必填的商机名称/客户为空时不校验也不写 unknowns

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

probe-missing-name：商机名称/客户空 → name 兜底 OPP-1、customer ""，unknowns 无缺失项

## 症状

商机表必填值空缺（商机名称、客户均为空）时不校验、不写 unknowns：`parseOpportunityRecord` 不产生 error，输出 `opportunity.name` 兜底为 ID "OPP-1"、`customer:""`，health 仅因其他缺表变待核实；unknowns 中没有任何「商机名称/客户缺失」项。页面会把空客户/空名当正常单子。

## 复现

```sh
node /tmp/deals-hunt-data-evidence/probe-missing-name.ts
# opp name "OPP-1" customer ""
# unknowns [...] 只含互动态/信号表/Pipeline 虚高，无商机名称/客户缺失
```

## 预期合同及出处

DATA-CONTRACT.md:47（商机名称/客户属必需列）、:293「字段缺失…会进入 unknowns 或风险状态」；EVIDENCE.md:57「字段为空 → 缺失」。

## 根因（已证）

`engine/records.ts:75-87` 仅校验 id/stage/金额/预计签约日/阶段概率，未校验 name/customer。

## 去重

archive 无「缺少商机名称」/空客户相关卡。


## 修法

`parseOpportunityRecord` 增补 `缺少商机名称` / `缺少客户` errors（空或纯空白）；deal-board/health 现有 errors→unknowns 通道会把该行显式写入 unknowns 并跳过正常展示。

## 牵出的失败类

同机制再次发生｜mistakeClass: dict-prototype-and-input-validation｜处置：L1 类修——必填商机字段在唯一 parser 处校验，错误统一进 unknowns。

## 修复判据

商机名称/客户为空的 sample row 不再渲染为正常单，unknowns 有「商机 OPP-1101」并含缺少商机名称/缺少客户；正常数据无新增 unknown。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：buildHomeSnapshot(temp) 中 OPP-1101 被跳过并写 unknowns「缺少商机名称；缺少客户」；engine 输入合同测试 2/2；pnpm test 1074/1074。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/records.ts",
    "tests/engine/input-contract-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/input-contract-hardening.contract.test.ts",
    "exit": 1,
    "output": "旧空 name/customer：name 兜底 OPP-1、customer \"\"，unknowns 无商机名称/客户缺失项"
  },
  "green": {
    "command": "node --test tests/engine/input-contract-hardening.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/input-contract-hardening.contract.test.ts"
  },
  "mistakeClass": "dict-prototype-and-input-validation",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设商机行只要有 id/金额/阶段就可用；实测 name/customer 空时 name 兜底 ID、customer \"\"、unknowns 无条目，已按必填字段校验并在未知项暴露。"
}
```
