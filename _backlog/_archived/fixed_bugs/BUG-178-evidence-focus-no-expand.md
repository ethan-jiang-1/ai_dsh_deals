---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-178：docked 证据抽屉先看「金额缺口」再点 gap-hero 警报「看证据」：focusEvidenceId 主证据不展开（同 key 复用保留 open=false）

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

client 真实 React DOM（jsdom）：先 openGap 再点警报，aria-expanded 对拍首次直接打开警报。

## 症状

docked 证据抽屉先看「金额缺口」再点 gap-hero 警报「看证据」：focusEvidenceId 主证据不展开——gap 抽屉里该证据 aria-expanded=false；切到同一警报抽屉（focusEvidenceId=ev_a5118f9c8d7854c5918d，defaultOpen=true）后仍为 false；首次直接打开警报抽屉的对照组为 true。

## 分诊与授权

- 严重级：P2 — 只发生在「先开缺口证据、再点警报」的特定顺序，多一次点击即可展开；但写明的自动聚焦合同被破坏。
- 表面 / 边界：client（evidence-workbench.ts EvidenceItem / Home focusEvidenceId）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node runtime/hunt2/client-followup/repro-evidence-focus-no-expand.ts`（exit 1 = 缺陷复现；需要 /tmp/domtest 的 jsdom）。

依据：BUG-059 已修卡验收「按 focusEvidenceId 展开主证据」；index.ts:926 把 alert.primaryAction.evidenceId 设为 focusEvidenceId；evidence-workbench.ts:81-82 的 EvidenceItem 只在首挂用 useState(defaultOpen)，group key 由 index、item key=evidenceId-index。

## 根因（假设 → 已证）

已证 — gap 抽屉与 gap-hero-danger 警报的第 0 组第 0 条证据 key 相同（ev_a5118f9c8d7854c5918d-0），React 复用同一 EvidenceItem，open 状态保留 false；focusEvidenceId 变化只改 defaultOpen prop。

## 修法

EvidenceItem 新增 useEffect(() => { if (defaultOpen) setOpen(true) }, [defaultOpen])，同 key 复用项在 focusEvidenceId 翻转时自动展开。

## 牵出的失败类

同 BUG-059「focusEvidenceId 应展开主证据」残余失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（先 gap 再 alert 时 primary evidence 自动展开）；修前 exit 1。
- 负控/邻接：首次直接开警报仍展开。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/evidence-workbench.ts",
    "tests/client/client-state-edge.client.test.ts"
  ],
  "red": {
    "command": "node runtime/hunt2/client-followup/repro-evidence-focus-no-expand.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node runtime/hunt2/client-followup/repro-evidence-focus-no-expand.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/client-state-edge.client.test.ts"
  }
}
```
