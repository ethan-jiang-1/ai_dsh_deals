---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-312：工作流证据摘录带首尾空白：预检 trim 通过但 Exit Gate 缓存未命中，正确结论被降为不能接

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane E（RE-31 差分/多 Runner）：workflow-runner 的证据预检 cache 与 exit gate 原文校验对 trim 不一致；确定性脚本复现

## 症状

工作流某一步 `evidence[]` 的 `excerpt` 或 `file` 带首尾空白时，宿主预检 `createEvidenceChecker.check()` 会按合同 trim 后通过（`{ verified: true }`），但 Exit Gate 的 `evidence-verified` verifier 用的是**未 trim** 的 `rawRef.file`/`rawRef.excerpt` 去查当步预检 cache，key 对不上而 miss。于是合法证据被判为 `未在当前步骤预检原文缓存中命中` → `scope-exit-evidence` 失败 → `retry`（1 次）→ `downgrade-unverified` → 翻锁 → `status=degraded`、`verdict=不能接`。同一份正确输出只在摘录/路径首尾加一个空格，结论就从通过翻成不能接。

## 分诊与授权

- 严重级：P1 — 合同明确「摘录去掉首尾空白后按字面出现」；模型输出带首尾空白/换行很常见。结果是把已核实证据误判为未命中，强制降级并翻转结论（假阴性、错误结论）。
- 表面 / 边界：`tools/workflow-runner.ts` × `engine/workflow-gate-core.ts` / ② 行为（证据原文校验与 Exit Gate 缓存）
- DSH 不变量：fail-loud；不得把已核实证据降格为未知
- 触及面：none（本轮只报不修）
- 授权：本轮只报不修（用户 2026-12-25 直派）；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-e/e1-whitespace-evidence.ts`
边界：`workflow-runner.ts:333-390` 与 `workflow-gate-core.ts:1247-1253` — 实际输出：

```text
trimmed-check { verified: true }
status= degraded verdict= 不能接
scope calls= 2
exit receipt attempt= 0 action= retry failureDiffs= ["scope-exit-evidence: subPackageLocks[0] 未在当前步骤预检原文缓存中命中"]
exit receipt attempt= 1 action= downgrade-unverified failureDiffs= ["scope-exit-evidence: subPackageLocks[0] 未在当前步骤预检原文缓存中命中"]
evidenceChips= [{"file":"原始资料/锁约附件.md","verified":true}]
```

期望：trim 后逐字命中 → exit `pass` → `status=completed`，不产生 retry/downgrade。最小差异：`file: ' 原始资料/锁约附件.md '`、`excerpt: ' 甲方不可撤销锁定硬件子包 '`（首尾各一个空格）。

## 根因（假设 → 已证）

`collectEvidenceRefCandidates` 对 `file`/`excerpt` 做 `.trim()` 后写入 cache（`workflow-runner.ts:333-338`），`refKey` 用字符串精确拼接（`:346-348`），返回的 verifier 用 `cache.get(refKey(ref))`（`:390`）；而 `workflow-gate-core.ts:1247-1253` 的 `verifyEvidenceList` 把**未 trim** 的 `rawRef.file`/`rawRef.excerpt` 传给 verifier。预检 `createEvidenceChecker.check` 内部会 trim（`evidence.ts:284-298`）所以预检通过，但 cache key 不同一步未命中。合同：`docs/design/EVIDENCE.md:34`「去掉首尾空白、统一换行」；`docs/design/DATA-CONTRACT.md:275` exit Gate 强制逐字原文核验、耗尽后自动 `downgrade-unverified`。

## 牵出的失败类

证据规范化的归一化点不一致（预检 trim、gate 未 trim）｜处置：本轮仅建卡，不修。
