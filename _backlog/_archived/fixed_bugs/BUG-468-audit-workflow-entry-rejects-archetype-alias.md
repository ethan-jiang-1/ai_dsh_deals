---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-468：deals_audit_workflow 入口门禁拒绝 archetype alias 06a

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

live wf-composite-parallel-audit 顶层 archetypeId=06a → clarified，deals_analyze_deal 同值正常

## 症状

`deals_audit_workflow` 的入口门禁直接拒绝 archetype alias：给同一个合法 sampleDeal 的顶层 archetypeId 改成 `06a`，返回 `status: clarified, verdict: 待核实`，note=`请补充「archetypeId must be one of the supported archetypes (got 06a)」…`，零子角色。但同一个 06a 交给 `deals_analyze_deal` 正常接受并归一化为 composite。

## 复现

```sh
node /tmp/deals-hunt-host-tools/probe-live-min.ts
# LIVE alias 06a → ok true status clarified verdict 待核实 hasEval false
#   notes: 请补充「archetypeId must be one of the supported archetypes (got 06a)」…
```

## 预期合同

顶层 `deals_analyze_deal` 已接受 06a；`deals_audit_workflow.dealInput` 合同「与 deals_analyze_deal 字段一致」（tooling.ts:1460），应接受并归一化 alias 06a。

## 根因（已证）

`workflow-gate-core.ts:1042-1075` analyzeRequiredMissingPaths 用 `ANALYZE_ARCHETYPE_PAYLOAD_KEY[raw archetypeId]` 查表，:1072 直接报错；没有调用 resolveArchetypeIdAlias。

## 去重

无同条。


## 修法

`analyzeRequiredMissingPaths` 顶层 archetypeId 先 `resolveArchetypeIdAlias`（未知 alias 仍报原错）；`normalizeWorkflowDealInput` 先 canonicalize 顶层后再进入 workflow 门禁与 dry-run。

## 牵出的失败类

同机制再次发生｜mistakeClass: entity-identity-and-dedup｜处置：L1 类修——workflow 入口与 analyze 共用同一 alias 归一化。

## 修复判据

archetypeId=06a 的 composite sample 经 workflow 入口/dry-run 不再出现 archetypeId must be one of，normalize 后 archetypeId=composite；真实 dry-run 不 clarify。

授权：用户 2026-12-27 /goal 直派（W2）

## 修复落地（2026-12-27）

验证：normalize 06a→composite、sub ids canonical；deals_audit_workflow dry-run 接受 06a 且无 archetypeId clarify；W2 tool 测试 6/6。

审查：通过 — interrogate-W2/2026-12-27（0 P0/0 P1；4 P2：全部已修——按单型阈值限值、空/部分 explicit key 仍读 blueprint、unknowns/evidence item 类型校验、quote-core 其余 4 个 parser 严格分组）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/workflow-gate-core.ts",
    "packages/dsh-deals-butler/src/tools/workflow-runner.ts",
    "tests/tools/input-contract-hardening.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/input-contract-hardening.tooling.test.ts",
    "exit": 1,
    "output": "旧 live 06a → status clarified verdict 待核实，note=archetypeId must be one of the supported archetypes (got 06a)；deals_analyze_deal 同值正常"
  },
  "green": {
    "command": "node --test tests/tools/input-contract-hardening.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/input-contract-hardening.tooling.test.ts"
  },
  "mistakeClass": "entity-identity-and-dedup",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 workflow 入口 required-fields 与 deals_analyze_deal 使用同一 archetype 表；实测 06a 未走 resolveArchetypeIdAlias 被 clarified、零子角色，已在入口先归一化。"
}
```
