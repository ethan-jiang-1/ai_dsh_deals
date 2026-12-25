---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-332：workflow 证据 rememberSessionEvidence 缺 evidenceId 成空操作，证据芯片打开原文必 404

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane E：跑完整 runMultiRoleWorkflow 后对 chip 的 evidenceId 调 findSessionEvidence/findEvidenceById，均为 null/false；对比 deals_analyze_deal 正确路径

## 症状

workflow 证据芯片「打开原文」链路必 404：`preVerifyStepEvidence` 构造的 `evObj` 只有 `kind/file/locator/excerpt/verified`，**没有 `evidenceId`**；紧接着调用 `rememberSessionEvidence(dataDir, evObj)`，而该函数第一步就 `const id = evidence.evidenceId; if (typeof id !== 'string' || id === '') return`（`session-evidence.ts:47-51`）→ 空操作。之后才 `evidenceIdOf(evObj)` 得到 chip 的 `evidenceId`。结果：芯片显示在结果/UI 上，`toolview` 的 `openChip` 用 `scope:'session'` 打开 `/deals-butler/evidence?id=…`，`findSessionEvidence` 返回 null、`findEvidenceById(homeSnapshot)` 也 false → `EVIDENCE_NOT_FOUND` / `SESSION_EVIDENCE_EXPIRED`。对比 `deals_analyze_deal` 在 `tooling.ts:977-985` 是 `{...evObj, evidenceId: evidenceIdOf(evObj)}` 再存，说明这里漏了字段。

## 分诊与授权

- 严重级：P1 — workflow 证据（经核验的）在 UI 上永远打不开原文，证据可点击链路失效（EVIDENCE.md:25,40-44 的 `evidenceId` 路由契约）。
- 表面 / 边界：`tools/workflow-runner.ts` × `engine/session-evidence.ts` × `host/index.ts` / ② 行为（证据写入与打开）
- DSH 不变量：证据可回看（evidence id must resolve）
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-e/e11-evidence-session-store.ts`
边界：`workflow-runner.ts:368-376`（先 `rememberSessionEvidence(dataDir, evObj)` 再 `evidenceIdOf(evObj)`；evObj 缺 evidenceId）、`session-evidence.ts:47-51`、`host/index.ts:529-544`（scope=session 先 findSessionEvidence）、`client/toolview.ts:511-527` — 实际输出：

```text
status= completed chips= 1 verified= 1
chip evidenceId= ev_fa72464e8eca87ae7711 file= 原始资料/锁约附件.md
findSessionEvidence(dataDir, chipId) = null
findEvidenceById(snapshot, chipId) = false
```

期望：`findSessionEvidence` 返回该 evidence（芯片可打开原文并高亮）；同一条证据在 `deals_analyze_deal` 路径能存能开。

## 根因（假设 → 已证）

`workflow-runner.ts:368-376` 在 `evidenceIdOf(evObj)` 之前就用未带 `evidenceId` 的对象调 `rememberSessionEvidence`；`session-evidence.ts:47-51` 遇非字符串 `evidenceId` 直接 return。`tooling.ts:977-985` 的 analyze 路径正确地带了 `evidenceId`。

## 牵出的失败类

workspace 内证据登记时漏 evidenceId（session evidence store no-op）｜处置：本轮仅建卡。
