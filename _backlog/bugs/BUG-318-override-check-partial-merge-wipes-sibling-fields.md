---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-318：checkOverrides 部分字段保存整条覆盖 prior，擦掉同一 check 未编辑的 severity（手术式合并漏洞）

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane C：先 save severity:blocker 再只改 onFail 保存，读回 severity 回退 warn；改回默认还会删掉整条 check 覆盖 / 整份 workflows.override.json；RE-51 双投影 保存→读回对拍

## 症状

`checkOverrides` 的部分字段保存会把 prior 里同一条 check 的覆盖**整条替换**：先保存 `severity:'blocker'`（读回正确），再只保存 `onFail:'escalate-boss'`，读回变成 `severity:'warn'`（blocker 丢失）。若把 `onFail` 再改回默认值，会连带删掉整条 check 覆盖；当仅剩该覆盖时整份 `workflows.override.json` 被删掉。这是第四轮 Wave 5 P1-3「手术式合并保留未改字段」的相邻变体（方向是越改越松）。`matchesDefault` 只看 raw-only 的 `cleanChk`，随后 `nextCheckOvs[checkId] = cleanChk` 整条赋值 / `delete` 整条 prior。

## 分诊与授权

- 严重级：P1 — 静默丢失已保存的 policy 收紧（severity warn→blocker 被回退），违反 owner Note:18「手术式合并（保留未编辑的 …其他工作流配置）」。第四轮 P1-3 的测试只覆盖顶层字段，没覆盖同一 check 的兄弟字段。
- 表面 / 边界：`engine/archetype-override-store.ts` 的 checkOverrides 合并 / ② 行为
- DSH 不变量：fail-loud；不得静默丢失已确认的收紧
- 触及面：none（本轮只报不修）
- 授权：本轮只报不修（用户 2026-12-25 直派）；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-c/c3-partial-check-merge.ts`
边界：`archetype-override-store.ts:575-626`，关键 `:600-618` — 实际输出：

```text
step1 severity=blocker -> true 规矩已保存并立即生效
after step1 loaded: { severity: 'blocker', onFail: 'downgrade-unverified', enabled: true }
step2 onFail=escalate-boss -> true 规矩已保存并立即生效
after step2 loaded: { severity: 'warn', onFail: 'escalate-boss', enabled: true } (expected severity blocker preserved)
after step2 disk: {"moq-tooling-audit":{"checkOverrides":{"mfg-moq-exit-nre":{"onFail":"escalate-boss"}}}}
dir2 both set: { severity: 'blocker', onFail: 'escalate-boss', enabled: true }
dir2 step3 onFail=base(default) -> true
dir2 after step3 loaded: { severity: 'warn', onFail: 'downgrade-unverified', enabled: undefined }
dir2 disk: workflows file gone (ENOENT)
```

target：`milestone-mfg` / `wf-mfg-moq-tooling-audit` / `moq-tooling-audit` / `mfg-moq-exit-nre`（base `severity=warn, onFail=downgrade-unverified`）。

期望：只改 `onFail` 时应保留 prior 的 `severity:blocker`；把 `onFail` 改回默认只应修剪 `onFail` 那一项，不该删掉 `severity` 覆盖或整份文件。

## 根因（假设 → 已证）

`cleanChk` 只装 raw 里出现的字段；`matchesDefault` 只比对 **raw-only** 的 `cleanChk`（`:600-618`）；prior 的 `nextCheckOvs` 在 `:584-586` 已复制进来却随后被整条赋值覆盖（`:617`）或整条 delete（`:615`）。缺「prior 字段 ∪ raw 字段」的逐键合并。

## 牵出的失败类

手术式合并对同层兄弟字段失效（surgical merge sibling-field loss）｜处置：本轮仅建卡。
