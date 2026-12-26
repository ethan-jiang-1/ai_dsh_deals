---
name: deals-bug-hunt
description: Use when asked to hunt, explore, or report bugs in this repository without fixing them. Routes to DSH-native fan-out and inspection tools, tight executable feedback loops, source classification, and the bug:new reporting channel.
whenToUse: User asks to 抓 bug、探索性测试、只报 bug 先不修、做 bug 渠道演练或 postmortem，或要用 DSH 原生工具做测试分派。
---

# 抓 bug 与报 bug

规则边界先看 [AGENTS.md](../../../AGENTS.md)、[_backlog/bugs/README.md](../../../_backlog/bugs/README.md) 与 [deals-bug-fix](../deals-bug-fix/SKILL.md)。本技能只负责“怎么抓、怎么报”，不代替缺陷修复流程。

## 1. 先定范围与基线

- 用户说“只报不修”时，卡片停在 `排查中`，不改产品源码、不把缺陷顺手修掉。
- 先跑或确认 `pnpm check`、`pnpm probe:harness`、`pnpm probe:page`、`pnpm probe:schedule` 的基线；门禁绿不等于覆盖面，尤其不能替代真实页面、边界输入和验收审计。
- 按表面分工：engine / Host+tools / client+real page / harness+build+docs。对照 [deals-gates](../deals-gates/SKILL.md) 说明每条证据证明什么、不证明什么。

## 2. 抓：用 DSH 原生能力

- **并行探索**：用 `subagent`（或用户明确要求大扇出时的 `workflow`）按表面分派。每个子任务只读、不改仓库；临时数据用独立 `/tmp/...` 前缀；回来时交“精确命令或脚本 + 实际输出 + 预期合同 + 来源分类”。不要只交口头猜测。
- **运行时事实**：DSH 结构/工具/插件事实先加载 `dsh-doc`；用 `cordis_inspect` 只读查工具、服务、事件、Config、Slot 与主题，不拿记忆当 API。安装/挂载事实用 `plugin_manager` 的只读查询或隔离探针；不要为查事实改 profile。
- **真实页面**：默认用隔离 harness。`pnpm probe:page` 是 demo 正常路径回归；换数据目录或缺失/空/失败状态用 `pnpm probe:page:inspect`（打印页面文本、可截图、模拟离线刷新）；做 V8 多场景故事探索、留痕、截图、回放、真实 EN 巡检或挂载 DSH 原生 Inspector 用 `pnpm e2e:run --scenario <id|all> [--locale zh|en] [--inspector]` 与 `pnpm e2e:run --replay <run-dir>`（16 条 Story Charter 校验：`pnpm e2e:charters`，产物只落 `runtime/e2e-runs/`）。
  - **EN 实测**：不要靠改 `localStorage` 切语言；`probes/e2e/session.ts` 通过原生 `--patch` 写入 `locale.preference: en` 并给 Chrome 传 `--lang=en-US`。
  - **Inspector 采样**：`--inspector` 同时挂载 `dsh-experimental-inspector` 与 `dsh-client-ui-slot-inspector`，经 WS 调 `DSHInspector.getCordisTree`（真实节点仅有 `kind/uid/children`，无插件名）与 `Log.enable` 收集 Host 主线程 >200ms stall（`inspector.json`）。
  - **无 LLM 会话融合**：`probes/e2e/seeder.ts` 在 `os.tmpdir()` 装临时插件暴露 `/e2e-seed` 注入 `deals_quote` / `deals_audit_workflow` 轮次，用于打穿 `SessionDeskView` / `SmartRouterModal` 叠层。
  - **跨模块接缝清单**：每次大改后优先扫 ① `DATA_EMPTY` / 异常分支与 `workspaceBinding` 对称性、② `数据源映射.json` / `.xlsx` / 合同级 L1 文档在各消费者的一致性、③ `规则.json` × Layer-1 叠加 × `blueprintOverlay` 三层优先级、④ 跨 `asOf` 的 `ledgerSignature` 覆盖面、⑤ 多期回款/同名实体 `.find()` 与 React `key`、⑥ 所有 `aria-modal` 叠层的 LIFO `Escape`/焦点陷阱。
  需要人工视觉、键盘或桌面应用判断时，才考虑加载 `computer-use` 后使用 `cua_run_code`，并遵守其权限与前台说明。
- **可复现反馈环优先**：借 DSH `diagnosing-bugs` 的 Phase 1：每个候选 bug 要有一条**能红、确定、快、agent 可独立运行**的复现；确定性缺陷优先在所属测试文件加 `knownBug('BUG-NNN', { expectError }, fn)`（`tests/helpers/xfail.ts`，修好自动 `XPASS` 催转正）；跨边界缺陷用参数化 `probes/` 命令写在卡内 `## 复现`；禁止创建 `tests/repro/` 或 `_repro/` 临时目录。
- **流程证据**：归档卡验收、文档/生成物、发布 README、计数漂移用验收/流程审计，不要把它混同为真实页面测试。性能/卡顿才用 `inspector-trace`；查资料用 `research`。

## 3. 报：用缺陷通道工具

每张卡一个主要来源，写进 frontmatter `source`（gate 校验）：

| `source` | 怎么抓到 |
|---|---|
| `runtime` | 用户或运行中的页面/服务直接报告、真实使用中暴露 |
| `e2e` | 隔离 harness + 真实浏览器/探针/CDP 的页面状态 |
| `contract` | 读合同后对引擎/工具/route 边界输入的定向脚本 |
| `audit` | 归档验收、文档/生成物审计 |
| `toolchain` | harness、build-dist、打包等工具链自测 |
| `gate` | 现有 `pnpm test`/`verify`/gate-negative/probe 当场拦住 |

创建一个卡（自动取号、写 frontmatter、更新索引和来源计数）：

```sh
pnpm bug:new --title "一句话标题" --severity P2 --source contract \
  --how "怎么抓到的" --body-file /tmp/bug-body.md \
  --slug short-english-slug
```

- `--body-file` 从 `## 症状` 开始写后续分节；或给 `--symptom` 生成最小 `## 症状`/`## 复现`（缺的上下文后续补）。
- `--repro-file` 已于 2026-12-22 退役（零 `tests/repro/` 架构）：确定性缺陷在所属正式测试文件用 `knownBug('BUG-NNN', ...)`（随 `pnpm test` 运行且进 `tsc`）；跨边界缺陷写参数化探针命令。
- 同一活跃标题默认拒绝新建，相近标题会打印候选；确属新缺陷才加 `--force`。已归档旧卡相同标题会提示复发引用。
- 创建后 `pnpm bug:index` 可重建索引；`pnpm bug:stats` / `pnpm bug:stats --all --json` 看来源分布与 `reproHealth` 水位；最后跑 `pnpm backlog:verify`（或 `pnpm check`）。

## 4. 不要做

- 不修改 preset/共享 profile、不创建 schedule、不写业务数据、不绕过只读边界；本技能不是这些操作的授权。
- 不把未复现、未验证的猜测说成事实；不把 `probe:page` 通过说成视觉/可用性通过。
- 不创建完卡就悄悄修掉；用户要求只报时，报告里列出每张卡的级别、来源、证据面和未验证边界。
