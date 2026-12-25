---
status: 排查中
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-345：getSignatureDigest 只哈希 workflow 的 6 个字段，steps/门禁/正文改动不改变 ledgerSignature

> 严重级别：P2｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane D：注册 Layer 2 workflow 后分别改 summary/steps/门禁 severity，getSignatureDigest 两次相同；对照 overrides 全量 JSON 哈希

## 症状

`getSignatureDigest()` 的「内容摘要指纹」只哈希 workflow 的 6 个字段（`{ id, schemaVersion, stage, executor, title, gateCheckCount }`）；Layer 2 伴生包改 workflow 的 `steps`、门禁 severity/params、role markdown、skill 正文等，digest 不变（两次都是 `7b618a4abd54909d`）→ `computeLedgerSignature()` 的 `registryDigest` 不漂移，消费方得到「没有变化」。overrides 是全量 JSON 哈希，对比之下 workflow 明显漏。

## 分诊与授权

- 严重级：P2（可辩 P1）— 指纹用于会话「已漂移」徽标 / 快照指纹；Layer 2 改动低频。
- 表面 / 边界：`engine/archetype-registry.ts` getSignatureDigest / ② 行为
- DSH 不变量：同一事实摘要须覆盖全部内容
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/D02-digest-coverage.ts`
边界：`archetype-registry.ts:891-916`，关键 `:903-910` — 两次改 summary/steps/v2 门禁 severity 后 digest 均为 `7b618a4abd54909d`。

## 根因（假设 → 已证）

`:903-910` 只序列化 6 个字段，不含 summary/steps/v2（steps/dependsOn/entryGate/exitGate 的 check ids/params）/roleMarkdownById/workflowMarkdown/skillMarkdown/applicableArchetypes。

## 牵出的失败类

内容摘要字段白名单漏项（digest coverage gap）｜处置：本轮仅建卡。
