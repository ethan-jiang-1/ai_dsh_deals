---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-345：getSignatureDigest 只哈希 workflow 的 6 个字段，steps/门禁/正文改动不改变 ledgerSignature

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane D：注册 Layer 2 workflow 后分别改 summary/steps/门禁 severity，getSignatureDigest 两次相同；对照 overrides 全量 JSON 哈希

## 症状

`getSignatureDigest()` 的「内容摘要指纹」只哈希 workflow 的 6 个字段（`{ id, schemaVersion, stage, executor, title, gateCheckCount }`）；Layer 2 伴生包改 workflow 的 `steps`、门禁 severity/params、role markdown、skill 正文等，digest 不变（两次都是 `7b618a4abd54909d`）→ `computeLedgerSignature()` 的 `registryDigest` 不漂移，消费方得到「没有变化」。overrides 是全量 JSON 哈希，对比之下 workflow 明显漏。

## 分诊与授权

- 严重级：P2（可辩 P1）— 指纹用于会话「已漂移」徽标 / 快照指纹；Layer 2 改动低频。
- 表面 / 边界：`engine/archetype-registry.ts` getSignatureDigest / ② 行为
- DSH 不变量：同一事实摘要须覆盖全部内容
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/D02-digest-coverage.ts`
边界：`archetype-registry.ts:891-916`，关键 `:903-910` — 两次改 summary/steps/v2 门禁 severity 后 digest 均为 `7b618a4abd54909d`。

## 根因（假设 → 已证）

`:903-910` 只序列化 6 个字段，不含 summary/steps/v2（steps/dependsOn/entryGate/exitGate 的 check ids/params）/roleMarkdownById/workflowMarkdown/skillMarkdown/applicableArchetypes。

## 牵出的失败类

内容摘要字段白名单漏项（digest coverage gap）｜处置：本轮仅建卡。

## 修法

`getSignatureDigest()` 把 entry.workflows 整体内容（summary/steps/gates/role markdown/…）纳入 hash，不再只哈希 id/schemaVersion/stage/executor/title/gateCheckCount。

## 修复判据

同一注册改 steps 或 summary → digest 变；相同内容 digest 同（既有）。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-b2（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch B2（首轮 5 P2 已修，复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/archetype-registry.ts",
    "tests/engine/workflow-gate-core.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-345' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 1,
    "output": "BUG-345 新回归断言在 7ca0e82 基线 worktree 复跑失败（红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-345' tests/engine/workflow-gate-core.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/workflow-gate-core.contract.test.ts"
  },
  "mistakeClass": "registry-digest-workflow-content-gap",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时校验/加载顺序与 CLI 行为守卫；无编译期类型或集中门禁可直接捕获"
}
```
