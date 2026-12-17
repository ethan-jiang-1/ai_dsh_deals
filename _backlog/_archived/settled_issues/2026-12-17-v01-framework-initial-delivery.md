---
status: 已结
opened: 2026-12-17
---

# 生意管家 V0.1 框架初始交付

> 立卡：2026-12-17 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [Agent Notes](../../../notes/README.md) · [ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md)

**问题与期望结果：** 把《生意管家 V0.1》从需求文档变成一个可以运行、可以继续迭代的 DSH 原生框架。它不是聊天框或看板，而是一个只读的生意参谋环境：首页回答三个入口问题，agent 用确定性工具和可追溯证据给出判断，流程与行业知识沉淀在 skills 与预设里。
**当前情况：** DSH `0.3.0-rc.2` 运行在当前 Web profile；本仓已落盘 bundle、确定性引擎、preset、工具、skills、client 面板、Host route、独立 harness 脚本与 DSH 原生 Agent Notes。开发早期曾临时装进当前 Web profile，现已移除；插件不再注册到全局 DSH，独立 harness 只在专用 profile 中安装和启动。M1/M2/M5 的实现作为初始内容保留，细节修复与新增内容按 backlog 迭代。
**未决问题：** 真实 Excel/飞书接入、工作区绑定、老板的财务阈值与每周节奏的正式配置，以及评审发现的内容修复。它们分别记录在活跃卡中，不阻塞本卡定义的 V0.1 脚手架；本卡不假装已解决它们。
**下一步：** 收口框架外壳：独立 harness 安装/启动、DSH 原生 Agent Notes 与门禁、文档与验证记录；把细节评审和内容扩展留在 backlog，不在框架形态确定前继续堆内容。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 相关决定写入 [数字由代码计算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)、[V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)、[首页读只读 Host 路由](../../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md)；流程与 harness 边界见 [DSH 原生 Agent Notes](../../../notes/implemented/process/2026-12-17-dsh-native-notes-and-gates.md) 与 [插件交付自己的 harness](../../../notes/implemented/process/2026-12-17-plugin-provides-own-harness.md)。
- **范围边界：** V0.1 只做 M1 生意总览、M2 商机体检、M5 报价算账的基础闭环；不做 M3 标前判断、M4 方案生成、M6 承诺对账、M7 记忆沉淀；不写回 CRM/财务/邮箱，不发邮件、不提交标书。

## 方案与取舍

- **确定性内核先于模型：** CSV/规则/快照读取、M1/M2/M5 计算、证据与置信度全部放在无依赖的 Node ESM 模块里；DSH 工具只是薄适配层。模型负责调用、解释、组织与追问，不负责心算或猜测。
- **一个 bundle，多层入口：** Host 路由供首页读取，preset 内工具供 agent 使用，preset 同时挂只读 fs、skill 与 schedule 工具。工具只在 preset 作用域内注册，不污染其他会话。
- **首页先读 Host 聚合：** 三问面板读取 owner-only 的只读 Host 路由，不从浏览器自行算数或读文件。工作区绑定是已知缺口，单独立卡。
- **知识留在 skills 与规则文件：** 周节奏、风险分诊、报价谈判与数据契约进入 bundle 的 skills；可调阈值进入 `规则.json`，默认值在代码中可审计。
- **不使用外部依赖：** 当前框架用 Node 内置模块与浏览器提供的 React；CSV 由本仓解析，避免安装与供应链负担。
- **取舍：** 不引入 PTC/Code mode 做 V0.1 主计算路径（确定性工具已覆盖三问），不引入 Typert Remote（首页只需窄只读路由）；二者都在后续有真实需求时再评估。

## 验收标准

- 本仓可通过 `node tools/harness.mjs setup` 建独立 harness 专用 profile 并安装 `packages/dsh-deals-butler`，不触碰全局 Web profile；bundle 清单、图标、locales、preset 与 skills 均有效。
- preset「生意管家」实际挂载：`deals_scan`、`deals_overview`、`deals_health`、`deals_quote`、`deals_snapshot` 可见，工具只在 preset 内注册；会话工具读当前工作区的 `生意管家/`，页面读已知配置路径。
- 引擎可在演示工作区上产出 M1/M2/M5 结果：金额与比例用整数分/bps 计算，每个判断带证据、置信度、未知与来源清单；缺少来源时风险降级为待核实。
- 单元测试覆盖 CSV、金额/比例、概率/缺口、商机风险、报价四类成本、底线、敏感性、证据验证与周快照；`pnpm test` 全绿。
- 演示 L0 数据在 `deals-workspace/生意管家/`，含目标、商机、合同、回款计划、互动态、信号、报价、历史项目、快照与原始资料。
- 首页侧栏入口「生意管家」显示三个问题、关键数字、证据摘录、未知与数据源状态；共用主题 token，无硬编码颜色。
- 文档齐备：README、AGENTS、PRODUCT、ARCHITECTURE、DATA-CONTRACT、EVIDENCE、OPERATIONS、ROADMAP、VERIFICATION、GLOSSARY、DSH 原生 Agent Notes 与文档标准；`pnpm verify` 全绿。
- 结构检查、Agent Note 格式/分类检查、backlog 检查与本地链接检查纳入 `pnpm verify`。
- 独立 harness 的建 profile、装插件、配置组合与启动边界记录在 `docs/VERIFICATION.md`；没有浏览器控制时不把未渲染的面板说成已验证。

## 验收记录

- `pnpm test`：25 项通过；`pnpm verify`：通过（含 Agent Notes 与 backlog 检查）；`pnpm notes:verify`：通过。
- 独立 harness：在临时 `DSH_HOME` 用 `setup` 建专属 profile 并安装本包；启动时输出 `dsh web:`，无 `did not activate` / `ERR_MODULE_NOT_FOUND`。临时 home 与 token 已清理，未触碰全局 Web profile。
- 当前 Web profile 的旧开发安装已用 `plugin_manager remove_bundle` 卸载；DSH 报 `restart-required`，运行中的 DSH 需要重启才能完全卸载旧注册。`web` profile 的 `package.json` 已不引用本包。
- 没有验证到：页面真实视觉、真实模型会话、带认证浏览器对 Host 路由的 GET、真实 Excel/飞书数据。边界见 [验证记录](../../../docs/verification/VERIFICATION.md)。
- 评审遗留（不阻塞框架外壳）见 [后续内容迭代](2026-12-17-post-framework-review-iteration.md)。

## 关闭条件

验收项完成或未完成项有明确记录；工具/UI 的验证边界写进交付记录；本卡与 `docs/ARCHITECTURE.md` 同变更关闭并归档。用户尚未要求的真实数据接入不阻塞本卡。
