---
status: 调研中
opened: 2026-12-24
---

# 显性多角色协作 Workflow、出入口信息质量与 Gate 架构研究

> 状态：调研中 ｜ 问题：不同生意不仅需要暴露算账规则与经验，其内部 workflow（含多角色协作、每个角色的入口/出口信息质量与 Gate）也必须显性化，让 Fresh/Flash Agent 一看即懂、可安全调整，并最大化复用 DSH 0.3.0-rc.4 原生机制而不造两套系统 ｜ 消费者：[显性多角色协作 Workflow（Part A）](../../issues/2026-12-24-explicit-multi-role-workflows-part-a.md)（`待落地`，优先于 [Phase 2 待落地卡](../../_archived/settled_issues/2026-12-24-archetype-phase-2-dsh-native-extension.md)） ｜ 产出的卡：[2026-12-24-explicit-multi-role-workflows-part-a.md](../../issues/2026-12-24-explicit-multi-role-workflows-part-a.md) ｜ 结论：—

一句话主旨：**把每类生意的 workflow 升维为「角色表 × 入口/出口信息质量契约 × 确定性 Gate × 编排拓扑」的一等声明目录，运行态 100% 委托 DSH `0.3.0-rc.4` 原生 `dsh-workflow-ptc` / `spawn`（天然继承父 `deals` 只读沙箱）与 `ask_user_question`，我们只补 DSH 缺失的业务质量 Gate 与 Fresh/Flash Agent 2 跳可读的声明契约，绝不造第二套子代理调度系统。**

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| 为什么 Phase 1 现有 `workflow.json` 还不够用（精确缺口与文件） | [§一 问题本质](2026-12-24-explicit-multi-role-workflows-and-gates.md#一问题本质为什么-phase-1-的-workflowjson-还不够用) |
| DSH `0.3.0-rc.4` 原生多代理/工作流实码盘点与分工边界（5 条约束） | [§二 DSH 原生盘点与分工边界](2026-12-24-explicit-multi-role-workflows-and-gates.md#二dsh-030-rc4-原生多代理工作流实码盘点与分工边界) |
| 一等声明式 Multi-Role Workflow 目录结构与 JSON/TS 契约草案 | [§三 一等声明式契约草案](2026-12-24-explicit-multi-role-workflows-and-gates.md#三一等声明式-multi-role-workflow-契约草案freshflash-agent-2-跳友好) |
| 两个端到端多角色标杆样板（`composite` 4 角色 / `trade-epc` 3 角色） | [§四 两个端到端标杆样板](2026-12-24-explicit-multi-role-workflows-and-gates.md#四两个端到端多角色标杆样板供拍板) |
| 与现有 Phase 2 卡的边界分离及 Part A / Part B 两段式落地建议 | [§五 与 Phase 2 边界及两段式路线](2026-12-24-explicit-multi-role-workflows-and-gates.md#五与现有-phase-2-卡的边界及两段式落地建议) |
| 下次讨论待收敛拍板的 6 个核心问题 | [§六 待下次讨论收敛的 6 个核心问题](2026-12-24-explicit-multi-role-workflows-and-gates.md#六待下次讨论收敛的-6-个核心问题) |

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-24-explicit-multi-role-workflows-and-gates.md](2026-12-24-explicit-multi-role-workflows-and-gates.md) | 主筹划文档：现状缺口、DSH `0.3.0-rc.4` 原生多代理实码边界、Multi-Role Workflow + Entry/Exit Gate 声明契约、两个端到端标杆样板、两段式路线与 6 项待决问题 | 2026-12-24 |

## 调研边界

- **纯研究与筹划留档**：未改动 `packages/`、`presets/*.patch.yml`、`tests/`、`checks/`、`docs/product/ROADMAP.md` 或任何既有 issue / 归档卡 / DSH profile，未执行 `git commit` / `git push`。
- **一手事实依据**：本仓路径均指向已核验文件；DSH `0.3.0-rc.4` 包行为均实读自本机安装包（`@deepseek-ai/dsh-workflow`、`dsh-workflow-ptc`、`dsh-tool-subagent`、`dsh-agent-team`、`dsh-tool-ask-user`、`dsh-skill`、`dsh-commands`），以反引号标注，不建跨 `node_modules` 相对链接。
- **待立卡实机验证**：`preset-deals` 隔离 `workflowEngine` group 挂入 `dsh-workflow-ptc` 后子代理是否完整继承 `deals-tools` 只读守卫与取消清理、以及真实远端 LLM 多角色产出的信息质量 Gate 拦截率，均须待后续独立 issue 立卡实现时通过 `pnpm probe:harness` 与 L4 会话实测验证。
