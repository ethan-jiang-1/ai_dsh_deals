# Agent Note: 测试与性能架构 3.0（零 repro 目录、通用不变量引擎与双轨性能预算）

Status: implemented

## Problem

两轮 bug 猎取后，`tests/repro/` 膨胀到 104 个目录、149 个文件、9,164 行一次性脚本（占正式测试代码量的 64%），且其中 93 个已归档、38 个为字节级重复副本、70 个硬编码本机绝对路径，既不在 `tsconfig.json` 内检查，也不在 `pnpm test` 中运行。根因是缺陷通道只有入口（`bug:new --repro-file`）没有出口，且全仓与 backlog 死链门禁把历史归档卡上的 `tests/repro/` 链接变成了单向棘轮。同时，`tests/` 也出现了按历史批次命名的沉积岩文件（`bugfix.*`、`hunt-*`、`v2-*`）和缺少耗时/载荷预算的线性膨胀风险。

## Decision

建立与 [Feature 防逃逸 Note](../process/2026-12-19-feature-escape-prevention.md) 互补的三阶段测试与性能架构 3.0：

- **阶段 1 · 零临时复现目录与闭环门禁：** 彻底退役 `tests/repro/`（104 个目录已随归档清理）与 `--repro-file`。新增 [tests/helpers/xfail.ts](../../../tests/helpers/xfail.ts) 的 `knownBug('BUG-NNN', ...)`（修前必须按预期报错才记 `XFAIL`，修好后自动 `XPASS` 红灯强制原地转正为普通 `test()`）。新增 [checks/rules/test-architecture.ts](../../../checks/rules/test-architecture.ts) 作为单一规则源，在 `checks/verify.ts` 中硬拦三件事：禁用 `tests/repro` / `_backlog/repro` / `_backlog/bugs/_repro`、禁止已归档或不存在的卡残留 `knownBug()`、禁止新建 `bugfix`/`hunt`/`repro`/`vN` 批次命名测试文件（既有 15 个历史文件列白名单保持不变）。新增 [tools/governance/bugs.ts](../../../tools/governance/bugs.ts) 的 `pnpm bug:archive <BUG-ID>` 原子收口命令（校验无残留 `knownBug()`、`git mv` 归档、更新双索引并校验 `backlog:verify`），并在 `bug:stats` 与 `verify: ok` 摘要中显性输出 `xfail` 与 `repro-dirs` 水位。对不可变历史归档 `_backlog/_archived/` 中的旧 `tests/repro/` 链接与 14 张历史 `guard.path`（`BUG-066`、`BUG-078`–`085`、`BUG-087`–`091`）在 `checks/verify.ts` 与 `checks/rules/backlog.ts` 中采用严格限定的归档只读豁免，活跃卡与非归档文档继续严拒。
- **阶段 2 · 亚线性通用不变量引擎与 L2 共享底座：** 新增四套恒定代码量的不变量引擎：[tool-contract.contract.test.ts](../../../tests/tools/tool-contract.contract.test.ts)（遍历 `registerTools()` 全部工具验证 lossless JSON、detach 后 `presentationMeta`、未知参数与空白选择器）、[connector-state-machine.client.test.ts](../../../tests/client/connector-state-machine.client.test.ts)（25×16=400 步确定性状态机模型检验）、[deal-economics-invariants.contract.test.ts](../../../tests/engine/deal-economics-invariants.contract.test.ts)（7 类单型单调性、MOQ 不变性、反自欺与 8KB 画布载荷上界）与 [guard-boundary-matrix.tooling.test.ts](../../../tests/tools/guard-boundary-matrix.tooling.test.ts)（写动词、畸形策略 fail-closed、路径逃逸与密钥零回显向量表）。新增 L2 共享底座 [probes/shared/runtime-fixture.ts](../../../probes/shared/runtime-fixture.ts)（动态解析本机 DSH 包路径、零硬编码绝对路径，供 `harness-smoke.ts` 与 `page-smoke.ts` 复用）及 [probes/dsh/dsh-contract-smoke.ts](../../../probes/dsh/dsh-contract-smoke.ts)（接进 `pnpm check:runtime`，直接调用安装版 DSH `snapshotJsonValue()` 校验全部已注册工具）。
- **阶段 3 · 确定性双轨性能与复杂度预算：** 轨 A1 在 `pnpm test`（及 `pnpm test:raw` `--raw` 模式）接入 [tools/test/run-tests.ts](../../../tools/test/run-tests.ts)、[tools/test/cpu-budget.ts](../../../tools/test/cpu-budget.ts) 与 [tools/test/telemetry-reporter.ts](../../../tools/test/telemetry-reporter.ts)，限制并发为 `max(1, min(4, floor(cores / 2)))` 并幂等降为 `nice 10`（避免多仓同机争抢与嵌套 runner 叠加；`DEALS_TEST_WORKERS`/`DEALS_TEST_NICE` 可覆盖），输出单行 `health:` 遥测并强拦总耗时（默认 120s，CI 180s）与单测耗时（默认 25s）超限；轨 A2 在 [performance-budget.contract.test.ts](../../../tests/engine/performance-budget.contract.test.ts) 中验证 `10×` 合成工作区载荷上界、快照亚二次缩放比（≤ 15）及 store 通知线性度；轨 B 新增 [benchmarks/scale-bench.ts](../../../benchmarks/scale-bench.ts)（`pnpm bench`）覆盖 2,000 商机 / 1,000 报价 / 200 L1 笔记 / 500 行 xlsx / 600 次单型评估 / client VM 载入耗时与内存增量。

## Alternatives considered

**只把 `tests/repro/` 搬回 `_backlog/bugs/_repro/` 并靠人工归档时清理。** 留着临时目录后门且缺少机械不变量，过两轮仍会再次堆积；拒绝。

**重写 `_backlog/_archived/` 中 104 张历史归档卡以删除旧链接。** 违反仓库归档不可变规矩；改为严格限定于 `_backlog/_archived/` 的只读豁免，活跃区与非归档文档全部严拒；拒绝重写历史卡。

**每新增一个 bug 继续单写一份测试文件或复制启停 harness。** 随 bug 数量线性膨胀且易腐烂；改用 `knownBug()` 原地转正 + 通用不变量引擎 + 种子向量 + 共享 L2 fixture；拒绝。

**把大夹具墙钟毫秒数直接塞进 `pnpm check`。** 易受机器负载抖动导致误报；改为轨 A（确定性缩放比/载荷/通知次数 + 宽松测试套件预算）常驻 `pnpm check`，轨 B 大规模墙钟基准独立由 `pnpm bench` 执行；拒绝混跑。

## Consequences

- **立即收获真实防线价值：** 阶段 2 新不变量引擎首次运行即捕获并当场修复了 4 处真实缺陷：`connector-model.ts` 中 `toggleOfficialConnectLive()` 在 `bundleStatus === 'missing'` 时静默落入内存假连接、`toggleSourceForTurn()` 允许把 `missing` bundle 设为 `enabledForTurn: true`、`syncRemoteRuntime()` 在 bundle 变为 `missing` 时残留旧 `phase: 'connected'`，以及 `safe-path.ts` 中 `confineToDirectory` / `confineToDirectorySync` 对指向目录外的悬空符号链接漏检。
- **零复现堆积成为系统守恒律：** 仓库不再存在临时 repro 目录，`knownBug()` 数量受活跃 bug 数硬约束，遗漏清理或忘记转正都会直接使 `pnpm test` 或 `pnpm verify` 变红。
- **日常验证成本可控：** `pnpm check` 额外增加 `test-architecture` 检查、4 套通用不变量、1 套复杂度/载荷预算与 `tools/test/run-tests.ts` 遥测；`pnpm probe:dsh-contract` 增加极快的零 Chrome 真 DSH 输出契约探针。
- **历史取舍边界：** 15 个既有批次命名测试文件与 14 张历史归档卡的 `tests/repro/` `guard.path` 列入闭集白名单；如需考古原始复现脚本，直接查 Git 历史。
