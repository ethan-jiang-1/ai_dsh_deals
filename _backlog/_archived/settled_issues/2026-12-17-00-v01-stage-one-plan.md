---
status: 已结
opened: 2026-12-17
---

# 阶段一计划：从框架到第一次可用的三问

> 立卡：2026-12-17 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [ROADMAP 当前阶段](../../../docs/product/ROADMAP.md#当前阶段) · [阶段一执行卡（归档）](README.md) · [发布包](../../../_dist/README.md)

**问题与期望结果：** 用户 2026-12-17 要求回到最早的《生意管家 V0.1：产品意图与需求说明》，判断已有拆分是否对得上、哪些先做/哪些后做/哪些合理，并拟订一个按 issue 逐个实现、最终出现第一阶段交付物的计划。当前活跃卡里混着研究、决策、界面设计和不同阶段，没有执行顺序；按现状推进会同时开太多线，也容易把「框架已交付」误当成 V0.1。期望是锁定阶段一边界，固定一条可执行顺序，未决问题留在 research 或等用户拍板，后做版本留在路线图。
**当前情况：** 原始需求已保存为 [原始需求文本](../../research/requirements-v01-review/2026-12-17-original-requirements.md)；逐项对照见 [需求对照](../../research/requirements-v01-review/2026-12-17-requirements-coverage.md)；DSH 底层能力见 [技术支持调研](../../research/requirements-v01-review/2026-12-17-dsh-technical-support.md)。活跃卡已全部编号：`00` 本计划、`00a` 规则 gate、`01–08` 执行卡。UX 设计输入已转入 [界面设计研究](../../research/ux-ui-v1-prototype/README.md)，第一轮 01–08 可点击总览见 [round-one.html](../../research/ux-ui-v1-prototype/round-one.html)，界面按实现序号累加的活账见 [UI/UX 设计演进](../../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)；原框架评审汇总已拆分并入 01/08 后归档。
**未决问题：** 2026-12-17 用户要求按本计划 Promote 到 issue、准备推进。原需求自带的五个假设继续作为 V0.1 工作前提；L1 纳入阶段一；第一轮 01–08 设计作为执行输入；01→08 顺序按本表。02 路线与 08 回放范围/首页来源记录/who-to-fill 已由 owner 2026-12-17 决定并记录在对应卡/Note；00a 已结并归档（沿用默认假设）；04 已结并归档（合成夹具覆盖类型/失败类，真实老板工作簿仍为未验证边界）；05 已结并归档（本地 `原始资料/L1/` 只读导出；远程连接器/授权后置）、08 已结并归档（回归测试、规则警告、重复 ID、回放事实）；06 已结并归档（schedule 流程与隔离探针；真实用户任务仍等明确请求）、07 已结并归档（纸面模板/只读统计工具；自动记录/本地账本/真实试验后置）。阶段一执行卡 01–08 与 00a 均已结；本计划收口。真实老板数据/真实工作簿/真实 L1 来源授权/真实用户 schedule 创建与首两轮投递/真实模型会话/视觉与真实纸面试验列为未验证。
**下一步：** 阶段一执行卡 01–08 与 00a 均已结并归档；本计划收口。最终验证见 [验证记录](../../../docs/verification/VERIFICATION.md)，发布包见 [发布包](../../../_dist/README.md)。真实数据/授权/真实用户 schedule 创建等未验证边界保留。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 确定性引擎优先于 PTC/Code mode 见 [数字由代码计算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)；只读与 schedule 边界见 [V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)；首页 Host 路由见 [首页读只读 Host 路由](../../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md)。本计划不改变这些决定；只按技术调研修正措辞与范围（见 08）。
- **技术边界：** DSH 0.3.0-rc.2 的能力、缺口和部署限制以 [技术支持调研](../../research/requirements-v01-review/2026-12-17-dsh-technical-support.md) 为准；尤其「模型可换」主要是 provider 配置，「私有化」是单 owner 部署，`sandbox` 不是本插件功能，schedule 需要用户创建且 `this_session` 与 `new_once` 会话语义不同。

## 方案与取舍

### 阶段一目标

按原始需求的 V0.1：让老板本人用现有文件看到第一版「本周三问」，能核对证据、看到未知与数据缺口；面板与生意管家会话读同一份数据；不新增填表动作，不写回任何业务系统。M1/M2/M5 在这个边界内成立；M3/M4/M6/M7 不在阶段一。

**阶段一包含 L1 的第一条只读来源。** 原文要求「零录入」，而 M2 的互动态/信号必须从邮件、会议纪要或等价的原始材料中来；只靠手工中间表不能满足这一条。如果上线前拿不到任何 L1 来源的授权，不能默默降级为「L0 也算零录入」——回到本计划让用户决定是允许 M2 暂不满足零录入，还是把阶段一完成时间后移。L1 的具体来源、权限、证据坐标和 prompt-injection 边界仍先做只读探针。

### 执行顺序

执行卡序号已写入文件名（`2026-12-17-01`–`08-<slug>.md`），并行规则 gate 是 `00a`，本计划是 `00`。改变顺序先改本计划卡和文件名；不在别处另维护一份顺序。

| 序号 | 执行卡 | 依赖 / 门 | 完成时的可观察结果 |
|---|---|---|---|
| 01 | [第一版 UX 实现](2026-12-17-01-first-version-ux.md) | 已结并归档（2026-12-17） | 真实的 DSH 客户端面板出现答案先行的三问简报，含展开、证据抽屉、数据与口径、无数据状态；首页信任修复并入本卡 |
| 02 | [首页与会话的数据源绑定](2026-12-17-02-home-workspace-binding.md) | 已结并归档（2026-12-17） | 首页三问与会话工具读同一份数据；不读错公司 |
| 03 | [证据点开真实原文](2026-12-17-03-evidence-open-original.md) | 已结并归档（2026-12-17） | 首页每条证据能从摘录落到原文（或明确说明当前边界），不放假按钮 |
| 04 | [L0：Excel 直接读取](2026-12-17-04-l0-xlsx-direct-read.md) | 已结并归档（2026-12-17） | 老板现有 `.xlsx` 可直接作为 L0 数据源，证据保留工作表/行/列坐标；读不到仍明说 |
| 05 | [L1：第一条只读采证来源](2026-12-17-05-l1-evidence-intake.md) | 已结并归档（2026-12-17） | 本地 `原始资料/L1/` 的会议纪要/邮件导出进入 M2 证据链；不要求人工重填；远程连接器后置 |
| 06 | [每周三次主动开口](2026-12-17-06-weekly-rhythm.md) | 已结并归档（2026-12-18） | 专用会话内 `this_session` 的创建流程与隔离探针；真实用户创建待明确请求 |
| 07 | [验收指标与统计载体](2026-12-17-07-acceptance-metrics.md) | 已结并归档（2026-12-18） | V0.1 指标分层与纸面/只读载体；自动记录/本地账本/真实试验后置 |
| 08 | [引擎、证据与回放加固](2026-12-17-08-engine-evidence-hardening.md) | 已结并归档（2026-12-17） | 评审缺口有回归测试；证据/回放措辞与 DSH 技术事实一致；首页运行是否需产品级来源记录有结论 |

**界面设计账：** 每个改变 UI/UX 的执行卡完成后，把该序号的实际变化、截图与验证追加到 [UI/UX 设计演进](../../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)；不改变界面的卡也写「无 UI 变化」。历史记录不覆盖，按 01–08 留痕。

### 落地准备（2026-12-17 快照）

| 序号 | 当前状态 | 到“可以开工”还差什么 |
|---|---|---|
| 01 | 已结（归档） | 已交付；证据见 01 卡与 [设计演进](../../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md) |
| 02 | 已结（归档） | 已交付；`DEALS_DATA_DIR` 同时被首页与会话工具读取 |
| 03 | 已结（归档） | 已交付；证据抽屉原地打开原文，owner-only 只读证据路由 |
| 04 | 已结（归档） | 已交付；受限自写 xlsx 读取器，真实工作簿仍为未验证边界 |
| 05 | 已结（归档） | 已交付；本地 L1 导出、关键词派生、证据坐标与来源显示；真实邮箱/飞书连接器、来源授权与工具面重审后置 |
| 06 | 已结（归档） | 已交付；skill/OPERATIONS 与隔离 schedule 探针；未替老板创建真实任务 |
| 07 | 已结（归档） | 已交付；纸面/JSON 模板与只读统计工具；未自动记录/未落账本；真实试验与自动信号后置 |
| 08 | 已结（归档） | 已交付；回归测试、规则警告、重复 ID、回放事实复核；不改口径/只读边界 |
| 00a | 已结（归档） | V0.1 沿用默认规则作为显式假设；业务校准延后，见 [triggers](../../triggers.md) |

- **并行决策：** [规则阈值与财务口径的校准](2026-12-17-00a-rule-threshold-calibration.md)（已结）决定 V0.1 沿用默认规则作为显式假设，真实业务口径校准按 [triggers](../../triggers.md) 延后；原需求五个假设作为工作前提保留；第一轮 01–08 设计已作为 [01 的输入](2026-12-17-01-first-version-ux.md)。规则 gate 不占执行序号，但它们会阻塞真实上线或验收，不能被「已完成」掩盖。
- **不进入执行序号：** 规则阈值是并行 gate `00a`；UX 设计输入已经转入 [设计研究](../../research/ux-ui-v1-prototype/README.md)，原 UX 原型卡与框架评审汇总已归档（后者内容已分成 01 和 08）。这些不再作为活跃 issue 占用执行序号。
- **后做：** L2（CRM/项目核算/财务）；M3、M4、M6、M7；模型适配器/私有化部署的完整产品化；子 Agent 流水线；多租户。它们在 [ROADMAP](../../../docs/product/ROADMAP.md) 中已有版本位置，当前不立执行卡。DSH 技术调研表明：换模型优先用 provider 配置而不是写 adapter；私有化是部署/主机层面的工作；子 Agent 是 M3/M4 的协作原语；多租户 DSH 当前不支持。
- **不按原文照做：** 把基础三问切到 PTC `run_code` 上（确定性引擎已满足「数字由代码算」，且更可复现）；把 DSH 会话日志说成包含全部思维链/全量原始工具值；默认启用每周自动提醒（schedule 创建必须用户明确授权）；把 sandbox 当成产品内的读/网络隔离。

## 验收标准

- 2026-12-17 用户要求按阶段一计划推进；待拍板项有明确答案或明确保留。
- 01–08 各自在 issue 中写明可观察结果和验收条件；开始前达到 `待落地`，完成后以该卡证据验收，不在工作树外另建进度表。
- 每个改变 UI/UX 的执行卡在 [UI/UX 设计演进](../../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md) 中有按序号追加的实际记录；没有界面变化的卡也注明原因。
- 阶段一交付时：老板真实数据能走通三问，证据能点开核对，未知/缺数据清楚；首页与会话同源；有至少一条 L1 来源支撑 M2 的零录入承诺；主动节奏按用户明确要求建立并验证；验收指标口径经用户同意。
- 不属于阶段一的模块不悄悄混入；如要提前做，必须改本计划卡或另开带授权说明的卡。

## 落地记录

阶段一执行中；子卡 01–08 各自在自己的 `## 落地记录` 收证据；本卡在阶段一交付时汇总，收口时补 `json issue-evidence` 与 `审查：` 行。2026-12-17：01 已结并归档（本周三问简报、证据/数据抽屉、演示事实）；02 已结并归档（`DEALS_DATA_DIR` 统一首页与会话工具，无 UI 变化）；03 已结并归档（证据抽屉原地打开原文）；04 已结并归档（受限 xlsx 直读与工作表/行/列证据）；08 已转 `待落地`；08 的 owner 决定记录在 Note、文档事实已修正；05 已结并归档（本地 L1 导出与工具面评审记录）；08 已结并归档（引擎/证据/回放加固）；06 已结并归档（周节奏设计/隔离探针，真实用户任务待明确请求）；07 已结并归档（纸面/只读验收载体；真实试验/自动记录/本地存储后置）。阶段一 01–08 全部收口，本计划待最终验证与发布包。


**收口（2026-12-18）：** 00a 与 01–08 均已结并归档；本卡归档后本仓 14 张 issue 卡全部归档（0 活跃 / 14 归档），0 个 bug，11 个 method，14 篇 Agent Notes。最终验证：`pnpm test` 103/103；`pnpm check`（verify 14 notes / 14 issues / 0 bugs / 11 methods、gate-negative 5 个反例）；`pnpm probe:harness`、`pnpm probe:page`、`pnpm probe:schedule` 均通过；`node tools/demo.mjs --asOf 2026-12-17` 输出三问；`node tools/build-dist.mjs` 生成 [_dist/README.md](../../../_dist/README.md) 与 `SHA256SUMS`。最终记录以 [VERIFICATION.md](../../../docs/verification/VERIFICATION.md) 为准。

**过程偏差：** 04/05/06/07 在用户 2026-12-17 的直派指令与 owner 决定下连续实现并收口，未单独翻到 `待落地`；各卡均补齐验收标准、方案与取舍、红/绿证据、`json issue-evidence` 与审查。用户 2026-12-17 的「落地全部活跃 issue」和 2026-12-18 继续执行作为阶段一交付授权；真实老板数据/真实工作簿/真实 L1 来源授权/真实用户 schedule 创建与首两轮投递/真实模型会话/视觉与真实纸面试验未验证，未编造。

**验收标准逐条：**
| 验收标准 | 结果 | 证据 |
|---|---|---|
| 用户要求按阶段一推进；待拍板项有明确答案或明确保留 | pass | owner 决定记录在 02/08 回放、00a、04/05/06/07 卡与对应 Notes；真实数据/授权项保留 |
| 01–08 各自验收条件、证据与 UI 记录；不在工作树外另建进度表 | pass | 10 张执行卡（00a+01–08）均归档；UI ledger 按序号记录（02/06/07 注明无 UI 变化）；过程偏差见上 |
| 阶段一交付：三问、证据、未知、同源、本地 L1、周节奏流程、验收载体 | pass | 演示/合成数据三问与证据测试、page probe、L1/ xlsx 测试、schedule probe、metrics 工具与文档 |
| 老板真实数据/真实工作簿/真实 L1 来源授权/真实用户 schedule 创建与首两轮投递/真实模型会话 | human-pending | 未提供/未授权，未编造；演示与隔离验证替代，边界记录 |
| 不属于阶段一的模块不悄悄混入 | pass | 未接 L2/M3/M4/M6/M7；无业务写回/无外部连接器 |
| 验收指标口径经用户同意 | pass | owner 2026-12-17 决定 V0.1 不自动记录/不落账本；纸面/只读载体；自动记录需另开卡并同意 |

```json issue-evidence
{
  "changes": [
    "_backlog/_archived/settled_issues/2026-12-17-00a-rule-threshold-calibration.md",
    "_backlog/_archived/settled_issues/2026-12-17-01-first-version-ux.md",
    "_backlog/_archived/settled_issues/2026-12-17-02-home-workspace-binding.md",
    "_backlog/_archived/settled_issues/2026-12-17-03-evidence-open-original.md",
    "_backlog/_archived/settled_issues/2026-12-17-04-l0-xlsx-direct-read.md",
    "_backlog/_archived/settled_issues/2026-12-17-05-l1-evidence-intake.md",
    "_backlog/_archived/settled_issues/2026-12-17-06-weekly-rhythm.md",
    "_backlog/_archived/settled_issues/2026-12-17-07-acceptance-metrics.md",
    "_backlog/_archived/settled_issues/2026-12-17-08-engine-evidence-hardening.md",
    "docs/verification/VERIFICATION.md",
    "docs/operations/ACCEPTANCE-METRICS.md",
    "_dist/README.md",
    "_dist/SHA256SUMS"
  ],
  "criteria": [
    { "criterion": "用户要求按阶段一推进；待拍板项有明确答案或明确保留", "result": "pass", "evidence": "owner 决定记录在 02/08 回放、00a、04/05/06/07 卡与对应 Notes；真实数据/授权项保留" },
    { "criterion": "01–08 各自验收条件、证据与 UI 记录；不在工作树外另建进度表", "result": "pass", "evidence": "10 张执行卡（00a+01–08）均归档；UI ledger 按序号记录；过程偏差见落地记录" },
    { "criterion": "阶段一交付：三问、证据、未知、同源、本地 L1、周节奏流程、验收载体", "result": "pass", "evidence": "演示/合成数据三问与证据测试、page probe、L1/xlsx 测试、schedule probe、metrics 工具与文档" },
    { "criterion": "老板真实数据/真实工作簿/真实 L1 来源授权/真实用户 schedule 创建与首两轮投递/真实模型会话", "result": "human-pending", "evidence": "未提供/未授权，未编造；演示与隔离验证替代，边界记录" },
    { "criterion": "不属于阶段一的模块不悄悄混入", "result": "pass", "evidence": "未接 L2/M3/M4/M6/M7；无业务写回/无外部连接器" },
    { "criterion": "验收指标口径经用户同意", "result": "pass", "evidence": "owner 2026-12-17 决定 V0.1 不自动记录/不落账本；纸面/只读载体；自动记录需另开卡并同意" }
  ],
  "gates": [
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "pnpm probe:page", "exit": 0 },
    { "command": "pnpm probe:schedule", "exit": 0 },
    { "command": "node tools/demo.mjs --asOf 2026-12-17", "exit": 0 },
    { "command": "node tools/build-dist.mjs", "exit": 0 }
  ],
  "unverified": [
    "真实老板数据与真实工作簿",
    "真实 L1 来源授权与邮箱/飞书连接器",
    "真实用户明确要求后的三条 schedule 创建与首两轮投递/模型执行",
    "真实模型会话与 skills 行为",
    "浅色/窄屏/键盘焦点与真人可用性",
    "真实纸面验收试验、实际结果填写与自动采纳/点击指标",
    "DSH 版本升级后的行为"
  ]
}
```

审查：通过 — 阶段一 00a 与 01–08 均已结并归档，执行卡证据齐全；用户 2026-12-17 直派与 2026-12-18 继续执行作为交付授权；真实老板数据/真实工作簿/真实 L1 来源授权/真实用户 schedule 创建与首两轮投递/真实模型会话/视觉与真实纸面试验未验证，按 human-pending/未验证边界保留。

## 关闭条件

阶段一按本计划交付并得到用户确认；或者用户改变阶段一边界/顺序后，本卡按新决定更新或归档。每张执行卡的完成与否由该卡自己的判据承担，不用本卡代替验收。2026-12-18 在用户直派授权下收口；真实数据/真实工作簿/真实 L1 来源授权/真实用户 schedule 创建/真实模型/视觉与真实纸面试验为 human-pending/未验证边界。
