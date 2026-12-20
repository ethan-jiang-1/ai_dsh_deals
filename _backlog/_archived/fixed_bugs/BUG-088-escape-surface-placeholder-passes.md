---
status: 已修
severity: P2
opened: 2026-12-20
source: gate
---

# BUG-088：「不适用 —」连理由都没写也能通过已结 issue 的逃逸面/反例走查硬门：notApplicable 正则的 .+ 可以匹配破折号本身

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变异式反审 + RE-51 Runner 元验证：在临时副本里故意违反门禁/合同，跑真实 verify/backlog:verify/CLI；复现脚本 11-escape-surface-placeholder.ts（exit 1 = 门禁没拒绝）

## 症状

构造完整合规的已结 issue 卡（opened 2026-12-20，落地记录/issue-evidence/审查齐全），把 ## 逃逸面清单 与 ## 反例走查 正文都写成 `不适用 —` → backlog:verify exit 0 且 verify exit 0。notApplicable = /不适用\s*(?:[—–:：-]\s*)?.+/ 中 .+ 可以吃掉破折号本身（或任意单字符），所以缺理由仍过。

预期：「不适用」后必须给出非空理由；只写占位符「不适用 —」或「不适用 x」应被拒。

## 分诊与授权

- 严重级：P2 — P2 — 开于 2026-12-19 之后的卡仍可用一个无理由占位符绕过逃逸面硬门；形状门自证伪。
- 表面 / 边界：工具链 / 门禁与发布工具 / ④ 临时副本上的真门禁命令（keyless）
- DSH 不变量：不适用（仓库门禁形状）
- 触及面：none（仅报告，未改产品源码/门禁）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/11-escape-surface-placeholder.ts
# exit 1 = 缺陷复现（临时副本，不改真实仓库）
```

合同依据：_backlog/issues/README.md:94（已结 issue 的逃逸面硬门：纯文档/形状卡写「不适用 — 理由」）；_backlog/AGENTS.md:94；checks/backlog.ts:450-461

## 根因（假设 → 已证）

checks/backlog.ts:450（notApplicable 正则）；:455,460（六格/五字段硬门被它短路）

与 TG-04 独立（此卡有完整 landing 证据，仅逃逸面占位）。修法：分隔符后必须至少一个非分隔符字符（如 /不适用\s*[—–:：-]\s*(?!\s*$)[^\n]+/ 并要求 != 分隔符）。

未验证边界：未改真实卡。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补门禁负控；本轮只报不修。

## 修法

把「故意违规应被拒绝」的变异固化成 gate-negative 反例；修门禁时用真实入口/解析后的语义，不用字符串存在性。

## 修复判据

- 复现命令 exit 0（即变异被门禁拒绝）；以上预期成立。
- 正常仓库仍通过 pnpm check；补永久 gate-negative 反例。

## 复现文件

- [11-escape-surface-placeholder.ts](../../../tests/repro/BUG-088/11-escape-surface-placeholder.ts)
- [repro-common.ts](../../../tests/repro/BUG-088/repro-common.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控与全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "checks/backlog.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-088/11-escape-surface-placeholder.ts",
    "exit": 1,
    "output": "bug reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-088/11-escape-surface-placeholder.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/repro/BUG-088/11-escape-surface-placeholder.ts"
  }
}
```
