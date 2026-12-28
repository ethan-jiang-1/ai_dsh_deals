# methods/ · 按当前问题选择方法（7 份核心协议）

> 本目录于 2026-12-28 由 14 份精简合并为 7 份正交协议，消除重叠与跳转成本。仅在 `_backlog/` 内部处理未决问题时按需调用；一旦演进为全仓工程规范，核心合同应沉淀进 `docs/`、`CODING_STANDARDS.md` 或 Agent Note。

| 当前情况 | 方法 | 结果写在哪里 |
|---|---|---|
| 需求不清、缺证据或需要合成方案与出口 | [澄清需求、补证与方案合成](requirements-elicitation.md)（含原 `requirements-probes` / `requirements-synthesis`） | 原卡目标、证据、取舍与关闭条件（长依据进 [research](../research/README.md)） |
| 设计验收标准、选择真实证据路由、设计机器判据与裁决结果 | [验收设计、证据路由与裁决](validation-design.md)（含原 `validation-evidence` / `validation-judgment` / `judgment-design`） | 原卡 `## 验收标准`、`## 判据形状` 与逐项 pass/fail/blocked/human-pending |
| 新 Feature / 行为改动开工前，或设计类级守卫与反例走查 | [六格逃逸面、类级守卫与独立反例走查](escape-surface.md)（含原 `class-level-guards`） | 原卡 `## 逃逸面清单`、`## 反例走查` 与守卫测试 |
| 已建缺陷卡，从排查走到已修，或批后做一次短 Retro | [修复本仓 DSH 插件缺陷](bug-to-fix.md)（含原 `retro`） | 复现、根因、类、修法、`fix-evidence`、双轴审查与批次 Retro |
| 结论已确定，需要选择持久载体 | [结论去向](issue-to-note.md) | 原卡 `去向：` 行与目标 |
| 已批准 issue 在 `待落地`，要落地、验收与收口 | [issue 落地](issue-to-landing.md) | 原卡 `## 落地记录`、`json issue-evidence`、`审查：` 与归档 |
| 用户说「收口 / 告一段落」，清扫活跃 backlog | [backlog 收口清扫](backlog-sweep.md) | 活跃区只剩在办；已结/已修与无活跃消费者的 research 已归档 |

## 与会话技能的关系

相关步骤可配合会话技能（如 `grilling`、`domain-modeling`、`research`、`prototype`、`codebase-design`、`tdd`、`code-review`、`diagnosing-bugs`）；本目录补本仓卡片位置、授权边界与证据路线。技能不在场时直接按本目录协议执行并说明缺口。
