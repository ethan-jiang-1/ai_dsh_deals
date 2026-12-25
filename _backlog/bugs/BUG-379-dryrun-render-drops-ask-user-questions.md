---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-379：deals_audit_workflow 默认 dry-run 的 render 早退丢掉 askUserQuestions，模型看不到澄清问题

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane J：wf-composite-parallel-audit + dealInput{dealId:'MISSING-1'} 的 dry-run value 有 askUserQuestions=1，render 只 4 行波次、render includes question? false

## 症状

`deals_audit_workflow` 默认 `mode:'dry-run'` 的 render 早退（`render.ts:842-849`），丢掉 value 里已有的 `askUserQuestions`：以 `wf-composite-parallel-audit` + `dealInput {dealId:'MISSING-1'}` 为例，result 有 `askUserQuestions:1`（question「请补充「composite.subPackages」，否则无法完成「拆包与锁约审校」。」、fieldPath `composite.subPackages`），但 render 只显示 4 行波次文本，`render includes question? false`；`deals_archetypes action=workflow-dry-run` 同样丢。`render.ts:856-861` 的 askUserQuestions 渲染在 dry-run 早退之后（live 分支有）。

## 分诊与授权

- 严重级：P1 — 默认 dry-run 路径丢模型可见的澄清问题（默认路径丢状态/丢行动信息，模型无法知道要问什么）；DATA-CONTRACT:277「dry-run 含 archetypeId/kind/askUserQuestions」、EVIDENCE.md:89 工具结果文本是模型可见面。
- 表面 / 边界：`tools/render.ts` 的 dry-run 分支 × `tools/tooling.ts` / ② 行为（模型可见 render）
- DSH 不变量：model-visible 信息不丢；dry-run 也要给出可执行下一步
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-j/probe-dryrun.ts`
边界：`render.ts:842-849`（dry-run 早退）、`:856-861`（askUserQuestions 渲染只在 live 之后）、`tooling.ts:1506` — 实际输出：

```text
【多角色核查预演】混合大单多角色并行锁约与毛利复核（wf-composite-parallel-audit） · 预计动作 block · 预计调用子角色 1 次
- 波次 1：拆包与锁约审校(scope-auditor)=clarify
...
render includes question? false
ARCH keys: [ 'ok', 'dataDir', 'action', 'dryRun' ] dryRun.clarifyQuestions: 1
```

期望：render 至少列出 `askUserQuestions` 的 `fieldPath`/`question`（与 live 分支同样渲染）。

## 根因（假设 → 已证）

dry-run 分支在渲染 `askUserQuestions` 之前 `return lines.join('\n')`；value 里早已有 `askUserQuestions: dryRun.clarifyQuestions`（`tooling.ts:1506`）。

## 牵出的失败类

模型可见 render 早退丢掉已有结构化字段（render early-return drops questions）｜处置：本轮仅建卡。
