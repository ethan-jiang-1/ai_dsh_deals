# Agent Note: 每周三次主动开口的 schedule 设计

Status: implemented

## Problem

产品原则是「有节奏」：不等老板问，每周主动开口三次（周一钱够不够、周三哪单要出事、周五报价/条款回看）。但 V0.1 没有创建任何定时任务，技能里只有一句「可以用 schedule 工具」。DSH 0.3.0-rc.2 的 schedule 有三种目标：`this_session`（回到调用会话）、`new_once`（首次创建后复用同一新会话）、`new`（每次新开）。从 Automation tasks 页手工创建的新会话默认用默认 preset，不能保证进入「生意管家」角色和正确的工作区。创建还需要用户明确要求；Host 不在时不会投递，投递回执也不等于模型已执行。

## Decision

- 三条提醒只在用户明确要求后创建；安装、打开面板或周检时不自动创建、修改或删除定时任务。
- 在专用「生意管家」会话内用 `schedule_create` 的 `this_session` 创建三条任务，全部回到这个会话。时间（Asia/Shanghai）：周一 08:30「钱够不够」（`deals_overview`）、周三 08:30「哪单要出事」（`deals_health`）、周五 16:30「报价与条款回看」（`deals_quote`）。
- 创建前确认用户明确要求、工作区/数据目录、专用会话和时间；先用 `schedule_list` 查重，有就报告，不重复创建。创建后用 `schedule_list`/`schedule_view` 核对 target、preset、下次时间，并报告 task id 与下次时间。
- 三条 prompt 自包含并先 `deals_scan`；缺数据/读不到要明确说哪一问受影响，不编造。主动投递沿用周检回答方式：结论先行，最多 3 行结论 + 3 件待办，不贴工具全文。没数据时明确说读不到，不沉默、不猜。
- 固定 rrule 示例（两行之间是换行；DTSTART 可写过去的本地时间，工具从创建后的下一个发生时点开始）：周一 `DTSTART;TZID=Asia/Shanghai:20260105T083000` / `RRULE:FREQ=WEEKLY;BYDAY=MO`；周三 `DTSTART;TZID=Asia/Shanghai:20260107T083000` / `RRULE:FREQ=WEEKLY;BYDAY=WE`；周五 `DTSTART;TZID=Asia/Shanghai:20260102T163000` / `RRULE:FREQ=WEEKLY;BYDAY=FR`。
- 不新增面板「节奏」状态入口；状态以 DSH 自带 Automation tasks 页和 `schedule_list`/`schedule_view` 为准。面板入口若要加，另开卡，避免首屏塞第四条。
- 隔离验证：`pnpm probe:schedule` 在临时 `DSH_HOME` 里创建一个专用 deals 会话，通过 Host schedule service 创建三条 weekly RRULE 任务、核对 target 都是同一会话、核对下次本地时间（周一/周三 08:30、周五 16:30 Asia/Shanghai），然后删除三条任务并确认没有活动任务。探针不触碰用户 profile。
- 技能与运营文档同步：`deals-weekly` skill 写清创建流程、rrule、prompt、查重和投递限制；OPERATIONS 写清时间、目标、确认/查重/核对与 Host 不在时的边界。

## Alternatives considered

**用 `new_once` 让三条提醒各开一个会话。** 三条任务会各自复用各自的新会话，不能保证都在同一个专用「生意管家」会话；owner 已决定专用会话内 `this_session`；拒绝。

**安装或打开面板时自动创建。** 违反用户明确要求才创建 schedule 的规则；拒绝。

**从 Automation tasks 页手工创建三条。** 新会话默认用默认 preset，不能保证是「生意管家」；也容易绕过创建前确认；保留页面作为查看/管理入口，不把它作为默认创建路径。

**现在在面板加节奏状态入口。** 需要新的 Host/Client 读取面，且 DSH 自带 Automation tasks 页已能查看任务；06 不扩面板，另开卡再评估。

**用 OS cron 或外部脚本投递。** 不在 DSH 的会话/审计模型内，Host 不在与投递语义不可控；拒绝。

**现在直接在当前会话/用户 profile 创建三条真实任务。** 当前会话不是专用 deals 会话，且写用户 profile/创建真实 schedule 需要用户明确授权；owner 决定创建仍等用户请求。隔离探针只验证服务与语义，不创建真实任务；拒绝越权。

## Consequences

- 技能/运营文档给出了可执行的创建流程；隔离探针证明了 Host schedule service 能创建三条 weekly RRULE 任务并正确指向同一个专用 deals 会话，且下次本地时间正确。
- 没有创建任何真实用户定时任务；用户仍需在自己的专用「生意管家」会话中明确要求创建。真实老板工作区、Host 长期运行与首两轮投递/执行仍未验证。
- 投递语义按 DSH 事实：Host 不在时不会投递；重复任务在重启后只投递最近一次错过的发生时点；`this_session` 在上一回合未结束时等待；投递回执只说明进入收件箱，不代表模型已执行。
- 06 没有 UI 变化；节奏状态看 DSH Automation tasks 页。若以后要在面板显示未设置/已设置/下次投递时间，需另开卡并处理 Host/Client 读取面。
