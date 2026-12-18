---
status: 已结
opened: 2026-12-17
---

# 每周三次主动开口的落地方式

> 立卡：2026-12-17 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [每周三次主动开口的 schedule 设计](../../../notes/implemented/architecture/2026-12-18-weekly-rhythm-schedule-design.md) · [deals-weekly skill](../../../packages/dsh-deals-butler/presets/deals/skills/deals-weekly/SKILL.md) · [OPERATIONS](../../../docs/operations/OPERATIONS.md#每周节奏)

**问题与期望结果：** 产品原则是「有节奏」：不等老板问，每周主动开口三次，每次只说该看的几件事（建议周一钱够不够、周三哪单要出事、周五报价或风险回看）。DSH 有 scheduling 能力，但节奏还没有为老板设置。
**当前情况：** 生意管家 preset 可挂 `schedule` 工具；技能里写有节奏建议。**没有创建任何定时任务**：用户尚未明确要求，且 DSH 的 schedule 目标会话会沿用当前会话的 preset 与工作区；需要先确认创建在哪个会话/工作区，以及反复投递时是复用同一会话还是每次新开会话。
DSH 0.3.0-rc.2 的日程工具支持 `this_session`（投递到调用会话）、`new_once`（每条任务各自首次创建并复用一个会话）和 `new`（每次新开）三种目标；要三条提醒进同一个专用会话，应在这个「生意管家」会话里用 `this_session` 创建；从 Automation tasks 页手工创建的新会话默认用默认 preset。Host 不在时不会投递，投递记录也不证明模型已执行。详见 [技术调研](../research/requirements-v01-review/2026-12-17-dsh-technical-support.md) §3。
**未决问题：** owner 2026-12-17 决定：三条提醒用专用「生意管家」会话内 `this_session`；时间先按周一 08:30、周三 08:30、周五 16:30（Asia/Shanghai）；创建仍等用户明确请求，不自动创建。仍待：用真实老板工作区做一次手动演练；没人发数据时沉默还是明确说「未读到」；推送长度；首两轮验证后再把规则写进 skill 的默认建议。
**决策（2026-12-18 owner 授权范围内）：** 无数据时明确说「读不到/哪一问受影响」，不沉默、不编造；主动投递沿用周检回答方式（结论先行，最多 3 行结论 + 3 件待办，不贴工具全文）；创建仍只等用户明确请求，不在安装/面板/周检时自动创建。隔离探针验证 Host schedule service；真实老板工作区演练和首两轮投递/执行仍未验证。06 不新增面板状态入口，状态看 DSH 自带 Automation tasks 页。
**下一步：** 用户在自己的专用「生意管家」会话里明确要求后，按 [deals-weekly skill](../../../packages/dsh-deals-butler/presets/deals/skills/deals-weekly/SKILL.md) 创建三条 schedule 并核对目标 preset/会话；创建前确认工作区、会话与时间；不提前创建。

**界面记录：** 本卡的界面变化按序号 06 追加到 [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 周节奏是产品原意；没有历史否决。只读边界见 [V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)。owner 2026-12-17 已决定目标/时间设计，但创建 schedule 仍需用户明确请求；实现决定见 [schedule 设计 Note](../../../notes/implemented/architecture/2026-12-18-weekly-rhythm-schedule-design.md)。
- **相关：** [触发条件](../../triggers.md) · [运营手册](../../../docs/operations/OPERATIONS.md#每周节奏) · [deals-weekly skill](../../../packages/dsh-deals-butler/presets/deals/skills/deals-weekly/SKILL.md)

## 方案与取舍

- **专用会话 + `this_session`。** 三条提醒都投递到同一个专用「生意管家」会话，沿用该会话的 preset 与工作区；不用 `new_once`/`new`，也不从 Automation tasks 页默认新会话创建。
- **明确时间与 rrule。** 周一 08:30、周三 08:30、周五 16:30（Asia/Shanghai）；skill 给出三条固定 rrule 与 prompt；`DTSTART` 可写过去的本地时间，工具从创建后的下一个发生时点开始。
- **用户明确要求才创建。** 安装、打开面板、周检都不自动创建/修改/删除；创建前确认工作区/数据目录、专用会话和时间，先 `schedule_list` 查重；创建后 `schedule_list`/`schedule_view` 核对并报告 task id/下次时间。
- **无数据与投递边界。** prompt 先 `deals_scan`；缺数据/读不到明确说哪一问受影响，不编造；Host 不在时不会投递；投递记录只说明进入收件箱，不等于模型已执行；重启后只投递最近一次错过的发生时点；`this_session` 在上一回合未结束时等待。
- **不加面板入口。** 06 不新增「主动节奏」状态入口；状态看 DSH 自带 Automation tasks 页；若要面板状态另开卡。避免首屏第四条和额外的 Host/Client 读取面。
- **隔离验证。** `pnpm probe:schedule` 在临时 `DSH_HOME` 创建一个专用 deals 会话，用 Host schedule service 创建三条 weekly RRULE 任务，核对 target/下次本地时间，然后删除并确认无活动任务；不触碰用户 profile。

## 验收标准

- `deals-weekly` skill 与 OPERATIONS 写清三条时间（Asia/Shanghai）、专用会话 `this_session`、用户明确要求才创建/不自动创建、查重与核对、无数据时明确说读不到、Host 不在时不投递；契约测试覆盖这些必需条款。
- 隔离探针能创建一个专用 deals 会话并创建三条 weekly RRULE 任务，三条都指向同一会话、下次本地时间分别为周一/周三 08:30 与周五 16:30，随后删除且无活动任务。
- 没有在用户当前/全局 profile 创建任何真实 schedule；没有改 preset；06 没有 UI 变化，UI 记录写明原因和状态查看面。
- 真实老板工作区、真实用户请求触发创建、首两轮投递/模型执行仍未验证，记录为边界；若要面板状态或真实创建，按用户请求/另开卡处理。

## 落地记录

**开工：** 2026-12-18（05/08 已交付）。范围：更新 `deals-weekly` skill 与 OPERATIONS 的创建/时间/目标/无数据/投递边界；补契约测试；新增隔离 schedule 探针；写 Note 与 UI 记录；不创建真实用户任务、不改 preset。

**红：** `tests/checks/weekly-rhythm.test.ts` 在更新 skill/OPERATIONS 前 2 项失败（缺少精确时间、`this_session`、用户明确要求、无数据/Host 不在条款）。补文档后 2/2 通过。隔离探针是本卡的运行态验证，不声称是模型主动创建任务的红/绿。

**变更：** `deals-weekly` skill 增加三条 rrule、prompt、查重/核对、无数据与投递限制；OPERATIONS 同步时间/目标/创建确认/查重/投递边界并加入 `pnpm probe:schedule`；新增 `tests/checks/weekly-rhythm.test.ts`；新增 `probes/schedule-smoke.ts` 与 `probes/schedule-probe/`，package 增加 `probe:schedule`；probes README 记录；新增 Agent Note [每周三次主动开口的 schedule 设计](../../../notes/implemented/architecture/2026-12-18-weekly-rhythm-schedule-design.md)；UI 记录 06「无 UI 变化」。

**逐条验收：**
| 验收标准 | 结果 | 证据 |
|---|---|---|
| skill/OPERATIONS 写清时间、this_session、用户明确要求/不自动创建、查重核对、无数据与 Host 不在 | pass | `tests/checks/weekly-rhythm.test.ts` 2/2；skill/OPERATIONS 正文 |
| 隔离探针创建专用 deals 会话 + 三条 weekly RRULE、同一 target、下次本地时间正确、删除无活动 | pass | `pnpm probe:schedule` exit 0（专用会话 `session-f20ea201-cc3f-43f3-b3af-f0da72a9e3ca`；三条任务随后删除，remaining active 0） |
| 无真实用户 schedule/无 preset 改动/无 UI 变化且记录 | pass | 未调用真实 profile schedule；preset 未改；UI 记录 06「无 UI 变化」 |
| 真实老板工作区/用户请求创建/首两轮投递执行未验证 | pass（记录） | 列入未验证边界；未声称已创建真实任务或已验证模型执行 |

**验证命令：** `node --test tests/checks/weekly-rhythm.test.ts`、`pnpm probe:schedule`、`pnpm test`、`pnpm check`、`pnpm probe:harness`、`pnpm probe:page`（均在交付前运行；见最终验证记录）。

审查：通过 — 自审（2026-12-18；范围：三条时间/目标/this_session、用户明确要求与不自动创建、无数据/Host 不在边界、隔离 schedule 探针、无真实用户 schedule、无 preset 改动、无 UI 变化）。

**未验证边界：** 真实老板工作区手动演练；真实用户请求后由模型在专用会话内调用 `schedule_create`（隔离探针走 Host schedule service，不证明模型会正确选 `this_session`/rrule/prompt）；首两轮真实投递与模型执行；Host 长期运行/重启后的投递；面板「主动节奏」状态入口（本卡不做，另开卡）。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/presets/deals/skills/deals-weekly/SKILL.md",
    "docs/operations/OPERATIONS.md",
    "tests/checks/weekly-rhythm.test.ts",
    "probes/schedule-smoke.ts",
    "probes/schedule-probe/package.json",
    "probes/schedule-probe/index.ts",
    "probes/schedule-probe/cordis.patch.yml",
    "probes/README.md",
    "package.json",
    "notes/implemented/architecture/2026-12-18-weekly-rhythm-schedule-design.md",
    "_backlog/_archived/research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md"
  ],
  "criteria": [
    { "criterion": "skill/OPERATIONS 写清时间、this_session、用户明确要求/不自动创建、查重核对、无数据与 Host 不在", "result": "pass", "evidence": "tests/checks/weekly-rhythm.test.ts 2/2；skill/OPERATIONS 正文" },
    { "criterion": "隔离探针创建专用 deals 会话 + 三条 weekly RRULE、同一 target、下次本地时间正确、删除无活动", "result": "pass", "evidence": "pnpm probe:schedule exit 0；三条任务随后删除，remaining active 0" },
    { "criterion": "无真实用户 schedule/无 preset 改动/无 UI 变化且记录", "result": "pass", "evidence": "未调用真实 profile schedule；preset 未改；UI 记录 06「无 UI 变化」" },
    { "criterion": "真实老板工作区/用户请求创建/首两轮投递执行未验证", "result": "pass", "evidence": "列入未验证边界；未声称已创建真实任务或已验证模型执行" }
  ],
  "gates": [
    { "command": "node --test tests/checks/weekly-rhythm.test.ts", "exit": 0 },
    { "command": "pnpm probe:schedule", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "pnpm probe:page", "exit": 0 }
  ],
  "unverified": [
    "真实老板工作区手动演练",
    "真实用户请求后模型在专用会话内调用 schedule_create（隔离探针走 Host schedule service）",
    "首两轮真实投递与模型执行",
    "Host 长期运行/重启后的投递",
    "面板主动节奏状态入口（本卡不做，另开卡）"
  ]
}
```

## 关闭条件

`deals-weekly` skill/OPERATIONS 写明创建与投递边界；契约测试与隔离 schedule 探针通过；没有创建真实用户 schedule 或改 preset；06 无 UI 变化并记录；真实老板工作区、模型触发创建、首两轮投递/执行等边界已记录；面板状态入口若要做另开卡。
