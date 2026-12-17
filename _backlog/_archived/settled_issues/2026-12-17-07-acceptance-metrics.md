---
status: 已结
opened: 2026-12-17
---

# 验收指标的记录与统计载体

> 立卡：2026-12-17 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [V0.1 验收指标与人工记录边界](../../../notes/implemented/architecture/2026-12-18-v01-acceptance-metrics-boundary.md) · [验收指标与纸面记录](../../../docs/operations/ACCEPTANCE-METRICS.md) · [只读统计工具](../../../tools/metrics.mjs)

**问题与期望结果：** 产品给出了五个可计算指标：标前判断命中率、方案人天、报价偏差、结论采纳率、证据点击率。没有记录载体，就无法知道第一版是否值得继续，也无法避免用「用户满意度」糊弄自己。
**当前情况：** V0.1 只产出判断与证据，不记录老板是否采纳，也不统计点击。当前聊天里的回答与卡片没有结构化「建议 ID」，因此无法稳定关联事后结果。
**未决问题：** owner 2026-12-17 决定：V0.1 不自动记录点击/采纳，不新增本地账本；取得用户明确同意后再决定存储。最小字段先按「建议 ID、被评对象、判断、置信度、证据引用、老板反馈、实际结果」纸面验证；仍待：采纳信号（点采纳/转发/照做）、谁来填结果、记录载体与隐私/保留期。
**决策（2026-12-18 owner 授权范围内）：** V0.1 不自动记录点击/采纳、不落本地账本、不做面板反馈控件/仪表盘；最小字段用纸面/JSON 人工记录，建议 ID 由记录人手动分配；老板或指定评审人手动填反馈与实际结果；提供只读 `tools/metrics.mjs`，只在显式 `--input` 时校验/汇总，不读默认数据目录、不写文件、不联网。指标按版本拆：标前命中率/方案人天/报价偏差后置到 M3/M4/真实结算；证据点击率 V0.1 不测；自动采纳信号、本地存储、保留期与撤回都需用户明确同意并另开卡。
**下一步：** 从 V0.1 三问中挑一组建议，由老板/指定评审人用纸面模板或 JSON 手工记录，实际结果后补；真实试验与谁补结果仍未验证。任何本地账本/自动记录/UI 反馈控件另开卡并先取得同意。

**界面记录：** 本卡的界面变化按序号 07 追加到 [UI/UX 设计演进](../../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 只读边界见 [V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)；如需本地记录，应新增 Agent Note。owner 2026-12-17 已决定 V0.1 不自动记录；实现决定见 [验收指标边界 Note](../../../notes/implemented/architecture/2026-12-18-v01-acceptance-metrics-boundary.md)。
- **相关：** [触发条件](../../triggers.md) · [产品意图](../../../docs/product/PRODUCT.md) · [验收指标与纸面记录](../../../docs/operations/ACCEPTANCE-METRICS.md) · [metrics 工具](../../../tools/metrics.mjs)

## 方案与取舍

- **不自动埋点。** V0.1 不记录证据点击、采纳、转发或操作；证据点击率不测；不用点赞/点击代替真实反馈。
- **纸面/JSON 人工记录。** 最小字段 `id`、`subject`、`judgment`、`confidence`、`evidence`、`feedback`、`actualResult`；可选 `recordedAt`、`recordedBy`。建议 ID 手动分配；实际结果可空/待补；反馈只认 采纳/未采纳/未反馈。
- **只读统计工具。** `tools/metrics.mjs` 显式 `--input`，校验并汇总反馈/置信度/实际结果/证据引用/无效记录；不读默认数据目录、不写文件、不联网。
- **指标按版本拆。** V0.1 只测人工采纳/反馈与记录完整性；标前命中率/方案人天/报价偏差后置 M3/M4/真实结算；证据点击率与自动采纳信号需用户同意/另开卡。
- **同意与保留。** V0.1 不落本地账本；任何长期存储都要用户明确同意，并先定范围、访问者、保留期与撤回；不向业务系统写回。
- **不做 UI。** 不新增采纳按钮、反馈控件或仪表盘；真实结果由老板/指定评审人手动补，不由模型推断。

## 验收标准

- 明确 V0.1 与 M3/M4 的指标分层；V0.1 不测证据点击率，不把内部历史偏差冒充报价偏差验收。
- 纸面/JSON 最小字段与模板可执行；建议 ID 手动分配；反馈只认 采纳/未采纳/未反馈；实际结果未出可待补。
- 只读统计工具显式输入、只读、无默认目录/无网络/无写入；校验并汇总有效/无效记录、采纳率（仅采纳/(采纳+未采纳)）、置信度、实际结果待补与证据引用；测试覆盖。
- 不新增自动点击/采纳记录、本地账本、面板反馈控件或仪表盘；不改工具 schema/preset/只读边界；没有向业务系统写回。
- 真实纸面试验、谁补实际结果、保留期/撤回与自动信号仍未验证，记录为边界；如要做，另开卡并取得用户同意。
- 07 无 UI 变化并写入 [UI/UX 设计演进](../../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)。

## 落地记录

**开工：** 2026-12-18（06 已交付）。范围：指标分层、纸面/JSON 最小字段与模板、只读统计工具、测试、Note 与 UI 记录；不自动记录、不落本地账本、不做 UI、不改数据合同/工具 schema/preset。

**红：** `tests/tools/metrics.test.js` 在 `tools/metrics.mjs` 不存在时整体失败（ERR_MODULE_NOT_FOUND）；实现工具后 3/3 通过。

**变更：** 新增 `tools/metrics.mjs`（只读校验/汇总，显式 `--input`，无默认目录/无网络/无写入）；新增 `tests/tools/metrics.test.js`；新增 [验收指标与纸面记录](../../../docs/operations/ACCEPTANCE-METRICS.md)；`tools/README.md`、`docs/operations/README.md` 与 package `metrics` 脚本同步；新增 Agent Note [V0.1 验收指标与人工记录边界](../../../notes/implemented/architecture/2026-12-18-v01-acceptance-metrics-boundary.md)；UI 记录 07「无 UI 变化」。

**逐条验收：**
| 验收标准 | 结果 | 证据 |
|---|---|---|
| 指标分层；V0.1 不测点击率、不冒充报价偏差验收 | pass | [验收指标与纸面记录](../../../docs/operations/ACCEPTANCE-METRICS.md) 指标分层表；Note |
| 纸面/JSON 最小字段与模板可执行 | pass | 文档模板/JSON 示例；字段规则 |
| 只读统计工具显式输入/只读/无默认目录/无网络/无写入；测试覆盖 | pass | `tests/tools/metrics.test.js` 3/3；工具只读汇总 |
| 不新增自动记录/本地账本/UI；不改 schema/preset/只读边界 | pass | 未加埋点/账本/控件；未改工具 schema/preset；工具无写入/网络 |
| 真实试验/谁补结果/保留期/自动信号未验证 | pass（记录） | 列入未验证边界；未声称已跑真实试验或自动记录 |
| UI 记录 | pass | [UI/UX 设计演进](../../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md) 07「无 UI 变化」 |

**验证命令：** `node --test tests/tools/metrics.test.js`、`pnpm test`、`pnpm check`、`pnpm probe:harness`、`pnpm probe:page`（均在交付前运行；见最终验证记录）。

审查：通过 — 自审（2026-12-18；范围：指标分层、最小字段/模板、只读统计工具、无自动记录/无本地账本/无 UI、无业务写回；测试与文档同步）。

**未验证边界：** 真实纸面记录试验；谁来补实际结果、补得多完整；保留期/撤回与本地存储（需用户同意）；自动采纳信号与证据点击率；M3/M4 的标前命中率/方案人天/报价偏差；面板反馈控件/仪表盘（本卡不做）。

```json issue-evidence
{
  "changes": [
    "tools/metrics.mjs",
    "tests/tools/metrics.test.js",
    "docs/operations/ACCEPTANCE-METRICS.md",
    "docs/operations/README.md",
    "tools/README.md",
    "package.json",
    "notes/implemented/architecture/2026-12-18-v01-acceptance-metrics-boundary.md",
    "_backlog/research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md"
  ],
  "criteria": [
    { "criterion": "指标分层；V0.1 不测点击率、不冒充报价偏差验收", "result": "pass", "evidence": "docs/operations/ACCEPTANCE-METRICS.md 指标分层表；Note" },
    { "criterion": "纸面/JSON 最小字段与模板可执行", "result": "pass", "evidence": "文档模板/JSON 示例；字段规则" },
    { "criterion": "只读统计工具显式输入/只读/无默认目录/无网络/无写入；测试覆盖", "result": "pass", "evidence": "tests/tools/metrics.test.js 3/3；工具只读汇总" },
    { "criterion": "不新增自动记录/本地账本/UI；不改 schema/preset/只读边界", "result": "pass", "evidence": "未加埋点/账本/控件；未改工具 schema/preset；工具无写入/网络" },
    { "criterion": "真实试验/谁补结果/保留期/自动信号未验证", "result": "pass", "evidence": "列入未验证边界；未声称已跑真实试验或自动记录" },
    { "criterion": "UI 记录", "result": "pass", "evidence": "UI/UX 设计演进 07「无 UI 变化」" }
  ],
  "gates": [
    { "command": "node --test tests/tools/metrics.test.js", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "pnpm probe:page", "exit": 0 }
  ],
  "unverified": [
    "真实纸面记录试验",
    "谁来补实际结果、补得多完整",
    "保留期/撤回与本地存储（需用户同意）",
    "自动采纳信号与证据点击率",
    "M3/M4 的标前命中率/方案人天/报价偏差",
    "面板反馈控件/仪表盘（本卡不做）"
  ]
}
```

## 关闭条件

V0.1 指标分层、纸面/JSON 最小字段与模板、只读统计工具、测试、Note 与 UI 记录完成；没有自动记录/本地账本/UI 控件/业务写回；真实试验、保留期/撤回、自动信号与 M3/M4 指标记录为未验证/后续；若要本地存储或自动记录，另开卡并先取得用户明确同意。
