---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-318：checkOverrides 部分字段保存整条覆盖 prior，擦掉同一 check 未编辑的 severity（手术式合并漏洞）

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane C：先 save severity:blocker 再只改 onFail 保存，读回 severity 回退 warn；改回默认还会删掉整条 check 覆盖 / 整份 workflows.override.json；RE-51 双投影 保存→读回对拍

## 症状

`checkOverrides` 的部分字段保存会把 prior 里同一条 check 的覆盖**整条替换**：先保存 `severity:'blocker'`（读回正确），再只保存 `onFail:'escalate-boss'`，读回变成 `severity:'warn'`（blocker 丢失）。若把 `onFail` 再改回默认值，会连带删掉整条 check 覆盖；当仅剩该覆盖时整份 `workflows.override.json` 被删掉。这是第四轮 Wave 5 P1-3「手术式合并保留未改字段」的相邻变体（方向是越改越松）。`matchesDefault` 只看 raw-only 的 `cleanChk`，随后 `nextCheckOvs[checkId] = cleanChk` 整条赋值 / `delete` 整条 prior。

## 分诊与授权

- 严重级：P1 — 静默丢失已保存的 policy 收紧（severity warn→blocker 被回退），违反 owner Note:18「手术式合并（保留未编辑的 …其他工作流配置）」。第四轮 P1-3 的测试只覆盖顶层字段，没覆盖同一 check 的兄弟字段。
- 表面 / 边界：`engine/archetype-override-store.ts` 的 checkOverrides 合并 / ② 行为
- DSH 不变量：fail-loud；不得静默丢失已确认的收紧
- 触及面：none（本轮只报不修）
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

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

## 修法

checkOverrides 对 prior 同 check 字段与本次 raw 字段做逐键合并（`mergedChk`），用合并结果跑 applyWorkflowOverride probe 与 matchesDefault 判定；对 enabled/onFail/severity 逐字段合并，params 按字段级覆盖（非深合并）。

## 修复判据

先保存 severity:blocker 再只保存 onFail:escalate-boss → 读回 severity 仍 blocker 且 onFail escalate-boss；把 onFail 改回默认只修剪 onFail 该字段，severity blocker 仍保留（逐字段 prune）。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-b1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch B1（首轮 P1 反代 origin 回归已回退，P2 快照上限/修剪已修，复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/archetype-override-store.ts",
    "tests/engine/archetype-override-store.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-318' tests/engine/archetype-override-store.contract.test.ts",
    "exit": 1,
    "output": "BUG-318 新回归断言在修复前失败（红；已在 e390b30 worktree 复跑）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-318' tests/engine/archetype-override-store.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/archetype-override-store.contract.test.ts"
  },
  "mistakeClass": "override-check-partial-merge-loss",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时输入形态与安全信号校验；无编译期类型或集中门禁可直接捕获"
}
```
