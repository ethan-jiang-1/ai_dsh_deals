---
status: 已修
severity: P2
opened: 2026-12-20
source: gate
---

# BUG-089：活跃 issue 索引表镜像对缺行不设防：把新卡从 README 表里删掉、正文留个链接，backlog:verify/verify 仍绿

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变异式反审 + RE-51 Runner 元验证：在临时副本里故意违反门禁/合同，跑真实 verify/backlog:verify/CLI；复现脚本 12-active-issue-index-mirror.ts（exit 1 = 门禁没拒绝）

## 症状

在副本新增一张 推敲中 issue 卡 + 索引表行 → backlog:verify 0；随后删掉该表行、仅在 README 末尾加 `另见 [probe card](…)` → backlog:verify exit 0 且 verify exit 0。activeIssueIndexProblems 对 `rows.get(file) === undefined` 直接 continue；顶层 indexProblems 只要求 README 某处有 markdown 链接（正文即可）。

预期：活跃 issue 必须在索引表有对应行（类型/状态/结论倾向与卡一致）；删行或改成只在正文链接应被拒。

## 分诊与授权

- 严重级：P2 — P2 — 活跃 issue 索引表镜像门可被绕开：类型/状态/结论倾向的已校验 truth 在删行后完全丢失，门仍绿。
- 表面 / 边界：工具链 / 门禁与发布工具 / ④ 临时副本上的真门禁命令（keyless）
- DSH 不变量：不适用（仓库门禁形状）
- 触及面：none（仅报告，未改产品源码/门禁）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/12-active-issue-index-mirror.ts
# exit 1 = 缺陷复现（临时副本，不改真实仓库）
```

合同依据：checks/README.md:11（活跃 issue 索引表镜像）；_backlog/issues/README.md 的「索引表里的类型、状态和结论倾向由 pnpm backlog:verify 对照卡片检查」；checks/backlog.ts:281-332

## 根因（假设 → 已证）

checks/backlog.ts:311-314（row === undefined 就 continue）；:281-291（只查链接出现，不要求在表）；:293-332（只校验存在行的字段）

当前活跃 issue 为 0，属于潜伏门；与 TG-04 的 落地记录门不同。修法：要求每个活跃 issue 至少一行（row 必存在），且 type/status/tendency 必须非空并一致。

未验证边界：未改真实 issues README；在副本中构造。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补门禁负控；本轮只报不修。

## 修法

把「故意违规应被拒绝」的变异固化成 gate-negative 反例；修门禁时用真实入口/解析后的语义，不用字符串存在性。

## 修复判据

- 复现命令 exit 0（即变异被门禁拒绝）；以上预期成立。
- 正常仓库仍通过 pnpm check；补永久 gate-negative 反例。

## 复现文件

- [12-active-issue-index-mirror.ts](../../../tests/repro/BUG-089/12-active-issue-index-mirror.ts)
- [repro-common.ts](../../../tests/repro/BUG-089/repro-common.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控与全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "checks/backlog.ts",
    "tests/checks/backlog.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-089/12-active-issue-index-mirror.ts",
    "exit": 1,
    "output": "bug reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-089/12-active-issue-index-mirror.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/repro/BUG-089/12-active-issue-index-mirror.ts"
  }
}
```
