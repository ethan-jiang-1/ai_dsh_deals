---
status: 已修
severity: P2
opened: 2026-12-18
source: audit
---

# BUG-023：EVIDENCE 仍写「采纳率等指标尚未实现」，与已结 07 的人工验收统计冲突

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

验收审计：对照已归档 07、ACCEPTANCE-METRICS、metrics 工具/测试，核查 EVIDENCE.md 的「尚未实现」声明。

## 症状

`docs/design/EVIDENCE.md:98` 仍写「证据点击、采纳率、证据点击率等指标尚未实现」；但已归档 07 已交付 `tools/metrics.ts`，`summarizeRecords` 返回 `feedback` 与 `adoptionRateBps`，`docs/operations/ACCEPTANCE-METRICS.md` 也写明手工 `采纳率` 可用只读工具汇总，`tests/tools/metrics.test.ts` 断言 `adoptionRateBps === 5000`。尚未实现的只是自动点击/采纳追踪与点击率，不是手工采纳率。

这直接关系到 07 是否「真正落地」的文档一致性：代码/操作文档已交付，证据合同仍声称未实现。

## 分诊与授权

- 严重级：P2 — 文档合同事实漂移；会误导读者认为 07 的人工采纳统计未做。
- 表面 / 边界：docs/design/EVIDENCE.md（07 声称的边界文档） / 文档合同
- DSH 不变量：不适用（文档事实对齐）
- 触及面：文档合同；修复为把文件改回当前已实现行为，不改决定
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 文本与测试对照

```sh
grep -n "采纳率" docs/design/EVIDENCE.md docs/operations/ACCEPTANCE-METRICS.md tools/metrics.ts tests/tools/metrics.test.ts
```

观测：`EVIDENCE.md:98`「尚未实现」；`ACCEPTANCE-METRICS.md` 说明手工反馈与只读工具汇总；`tools/metrics.ts` 返回 `adoptionRateBps`；`metrics.test.ts` 断言 5000 bps。运行 `node tools/metrics.ts --input <一条有效记录>` 也会输出采纳率（仅有可判定样本时）。

边界：只涉及手工验收指标，不包括自动点击/采纳信号（这些确实未实现，仍需用户同意/另开卡）。

## 根因（已证）

07 落地时更新了新的 ACCEPTANCE-METRICS 文档与工具，但没有同步旧的 EVIDENCE.md「已知限制」句子；该句把手工采纳率与自动点击指标混在一起。

## 牵出的失败类

同一机制第 1 次：新交付的验收能力未回写旧文档的「尚未实现」清单；同类文档漂移应随 07 的变更一次收口。

## 修法（初步）

把 EVIDENCE 限制句改为「自动点击/采纳追踪与点击率尚未实现；V0.1 另有人工记录/只读统计（见 ACCEPTANCE-METRICS）」；保留自动追踪需用户同意的边界。

## 修复判据

`docs/design/EVIDENCE.md` 不再把人工采纳记录说成未实现；只把自动采纳/点击率列为未实现，并链接已落地的 ACCEPTANCE-METRICS 与 metrics.ts。

## 修复落地（2026-12-18）

修订 EVIDENCE 指标限制表述，区分已落地人工记录与未实现自动化。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "docs/design/EVIDENCE.md",
    "tests/checks/bugfix.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-023' tests/checks/bugfix.contract.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-023' tests/checks/bugfix.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/bugfix.contract.test.ts"
  },
  "baseline": "02361b3"
}
```
