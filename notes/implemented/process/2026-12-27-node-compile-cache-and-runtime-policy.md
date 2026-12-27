# Agent Note: 启用临时目录 NODE_COMPILE_CACHE 与维持 Node 24.x 运行时策略

Status: implemented

## Problem

本仓的 `pnpm check:full` 每次执行会产生 250+ 次 Node 子进程 spawn：175+ 个 `node:test` 文件逐个起进程、`checks/gate-negative.ts` 在临时副本里重复启动 `checks/verify.ts` / `code-invariants.ts` / `node --test` 近 80 次、9 个运行时与浏览器探针反复调用 `dsh` CLI 与 `node`。接入前，[verify.yml](../../../.github/workflows/verify.yml) 未重定向 `NODE_COMPILE_CACHE`，本地未提供项目级缓存注入（且开发机未必安装 `direnv`），同时 [current-dsh.json](../../../docs/verification/current-dsh.json) 与各子包清单写的 `engines.node: ">=24.22.3"` 与已安装 DSH `0.3.0-rc.4` 的 `^24.22.3 || >=26.13.1` 不一致，会放过非 LTS 的 Node 25.x。

## Decision

- **开缓存、不升 Node：** 维持 CI 与本地统一运行 Node 24.x（[verify.yml](../../../.github/workflows/verify.yml) 保持 `node-version: "24.23.0"`），暂不升级 Node 26。
- **CI 重定向到 `runner.temp`：** 在 [verify.yml](../../../.github/workflows/verify.yml) 的 `actions/checkout@v4` 之后、首个 `pnpm`/`node` 调用之前通过 `$GITHUB_ENV` 写入 `NODE_COMPILE_CACHE=${{ runner.temp }}/node-compile-cache`，避免写入根分区 `/tmp` 或工作区目录，且不用 `actions/cache` 做跨 job 持久化。
- **本地项目级注入与显式关闭：** 根 `.envrc` 供 `direnv` 用户使用；同时新增零依赖共享模块 [compile-cache.ts](../../../tools/test/compile-cache.ts) 接入 [run-tests.ts](../../../tools/test/run-tests.ts)、[gate-negative.ts](../../../checks/gate-negative.ts)、[harness.ts](../../../tools/harness/harness.ts)、[runtime-fixture.ts](../../../probes/shared/runtime-fixture.ts)、[dist-smoke.ts](../../../probes/dsh/dist-smoke.ts) 与 [overlay-dump-smoke.ts](../../../probes/dsh/overlay-dump-smoke.ts)。仅在 `NODE_COMPILE_CACHE` 未定义且 `NODE_DISABLE_COMPILE_CACHE !== '1'` 时回落 `${XDG_CACHE_HOME:-$HOME/.cache}/node-compile-cache`，绝不覆盖 CI 或显式空串/关闭标志；`gate-negative.ts` 在外部未设环境变量时改用 `scratch/compile-cache`，随临时副本一起销毁，防止把一次性临时路径的缓存条目堆积进用户缓存目录。
- **单源对齐 `engines.node`：** 将 [current-dsh.json](../../../docs/verification/current-dsh.json)、根 `package.json` 及全部 5 个子包清单统一为 `"^24.22.3 || >=26.13.1"`，并在 [doctor.ts](../../../tools/harness/doctor.ts) 用 `satisfiesNodeEngine()` 完整解析 `^` / `>=` / `||` 分支（拒绝 Node 25.x）。守卫见 [compile-cache.tooling.test.ts](../../../tests/tools/compile-cache.tooling.test.ts) 与 [dsh-version.contract.test.ts](../../../tests/checks/dsh-version.contract.test.ts)。

## Alternatives considered

**升级 Node 到 26.x。** 当前瓶颈是串行步骤、全量 `tsc` 文件扫描与子进程 spawn 数量，而非 V8 运行时特性（Undici 8 / Buffer pool / Temporal 均非本仓痛点）；贸然升级还会引入 `module.register()` 移除与 ABI 变化等迁移成本。拒绝；重评估触发条件登记在 [triggers.md](../../../_backlog/triggers.md)。

**使用 `actions/cache` 跨 job 持久化 `node-compile-cache`。** 缓存按绝对路径与 Node/架构/uid 分桶，job 内复用临时目录已拿走大部分收益；跨 job 命中率低、体积增长且需维护失效策略。拒绝。

**写进全局 shell profile（如 `~/.zshrc`）、依赖默认 `/tmp` 或放入仓库工作区内。** 全局 export 会让无关项目共享堆积并造成收益错配；默认 `/tmp` 可能撑满 CI 根分区；放工作区会污染 checkout 与缓存断言。拒绝。

**指望 `NODE_COMPILE_CACHE` 解决 `tsc` typecheck 慢。** `tsc` 的大头是文件扫描与类型检查本身，编译缓存收益微弱；未来若 typecheck 成为瓶颈，应使用 `incremental` + `tsbuildinfo` 缓存。拒绝。

## Consequences

- **稳定降低多 spawn 重复编译成本：** 无需改动任何业务代码或测试断言；在受限沙箱无法写 `~/.cache` 时，Node 会静默退化为普通编译且无 stderr 污染。
- **与覆盖率自动互斥：** 未来若启用 `NODE_V8_COVERAGE` 或 `--experimental-test-coverage`，Node 会自动禁用编译缓存，精度不受影响。
- **免维护清理：** CI `runner.temp` 与 `gate-negative` 的 `scratch/compile-cache` 均随运行环境自动回收；用户可用 `NODE_DISABLE_COMPILE_CACHE=1` 或 `NODE_COMPILE_CACHE=""` 随时关闭。
- **门禁一致性：** 根与子包 `engines.node` 均锁死到 [current-dsh.json](../../../docs/verification/current-dsh.json)，与上游 DSH 引擎声明一致；升级到 Node 26 的触发条件见 [triggers.md](../../../_backlog/triggers.md)。
