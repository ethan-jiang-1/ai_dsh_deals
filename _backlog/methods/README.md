# methods/ · 按当前问题选择方法

> 本目录的方法仅供 `_backlog/` 内部处理未决问题时按需调用。一旦某套方法演进为全仓工程规范，其核心思想与合同应沉淀进 `docs/` 或 Agent Note；`docs/` 不依赖本目录的具体方法文件。

本目录的方法辅助 [backlog 流程](../README.md)：澄清需求、补事实、比较方案、设计验收标准、选择结论去向、修复缺陷。先用下表选一篇，再读它的步骤；每张卡不必跑完整套。执行到需要外部技能时，再加载会话中可用的技能；技能不在场时按现有文档继续，并说明缺口。

## 现在需要哪篇

| 当前情况 | 方法 | 结果写在哪里 |
|---|---|---|
| 需求不清楚、术语有歧义，或问题太大需要拆开讨论 | [澄清需求](requirements-elicitation.md) | 原卡上的目标、边界、已确认回答与待确认问题 |
| 缺事实，需要调研、询问或试原型；收到的报告尚未核实 | [补充证据](requirements-probes.md) | 短结论回原卡，长依据进 [research](../research/README.md) 并链接 |
| 需求已清楚，但不知道怎样算完成 | [设计验收标准](validation-design.md) | 原卡的 `## 验收标准` |
| 新 Feature / 行为改动开工前，或准备收口 | [Feature 逃逸面清单与独立反例走查](escape-surface.md) | 卡的 `## 逃逸面清单`、`## 反例走查` 与逐格证据 |
| 要加/改一个机器判据（门禁/状态推导/交付判定） | [设计判据](judgment-design.md) | 卡的 `## 判据形状` + 变异矩阵 |
| 已建缺陷卡，要从排查中走到已修 | [修复本仓 DSH 插件缺陷](bug-to-fix.md) | 卡的表面/边界、复现、根因、类、修法、判据、fix-evidence、去向 |
| 已修一个 BUG，要让同类邻接变体也红 | [类级守卫](class-level-guards.md) | 卡/RFC 的失败类、守卫形态与测试文件 |
| 高杠杆核心接口/seam 拿不准，或大需求动工前预重构 | 复用 `codebase-design` 技能做 `Design It Twice` / 只读热点扫描（成本护栏：普通 helper 禁用，拍板前零生产代码改动） | 方案对比与拍板结论回写原卡或 research |
| 一批缺陷修完，想弄清门禁为什么没挡住、下次怎么防 | [批次 Retro](retro.md) | 一份 research Retro 记录与按逃逸类列出的预防项 |
| 信息已齐，需要整理需求、比较方案或决定是否关闭 | [整理方案与结论](requirements-synthesis.md) | 原卡的方案、取舍、结论和关闭条件 |
| 结论已确定，需要选择持久载体 | [结论去向](issue-to-note.md) | 原卡的 `去向：` 行与目标 |
| 已有验收标准，需要知道用什么证据检查 | [选择证据](validation-evidence.md) | 卡的逐项证据路线 |
| 声称做完，需要检查是否符合要求 | [判断验收结果](validation-judgment.md) | 回到承载该工作的现有记录 |
| 已批准 issue 在 `待落地`，要落地、验收与收口 | [issue 落地](issue-to-landing.md) | 卡的 `## 落地记录`、`json issue-evidence`、`审查：` 与归档 |
| 用户说「收口 / 告一段落」，或一段工作结束要清扫活跃 backlog | [backlog 收口清扫](backlog-sweep.md) | 活跃区只剩在办；已结/已修与无活跃消费者的 research 已归档 |

## 与 DSH 技能的关系

当会话技能目录里有对应技能时，方法执行到相关步骤应加载并使用它，例如：`grilling` 与 `domain-modeling`（澄清需求）、`research` 与 `prototype`（补证据）、`codebase-design`（接口与测试缝）、`tdd`（验收设计）、`code-review` 与 `diagnosing-bugs`（审查/修复）。技能是通用做法；本目录补本仓的卡片位置、文件路径与授权边界。技能不在场时，不假装调用过，直接按方法中写明的步骤执行并记录缺口。

## 粒度

大而模糊的目标先在同卡画粗粒度决策依赖：目标、已决、精确问题/前置、未展开范围与排除项。每个 session 推进一个需要人判断的分支；独立查证可并行。候选实施步骤只在确实需要时留在卡上；小问题不硬拆。候选步骤不是任务文件或授权；复杂实施按需使用会话内 plan/todo。

## 外部材料

参考项目 `ai_dsh_deep_research` 的 `_backlog/` 方法（含 requirements/validation/bug-to-fix 系列）是外部历史参考，不是本仓所有权，也不应假设该仓在本机存在。本仓已按自己的单元测试、DSH 插件安装面与 DSH 原生 Agent Notes 做了缩减；本仓权威以 [_backlog/README.md](../README.md) 与本目录为准；若之后要补方法，优先复用会话中可用的技能，再写本仓的落地位置。
