# Agent Note: 隔离验证与 profile 操作授权

Status: implemented

## Problem

仓库把 `tools/harness/harness.ts setup` 和 `pnpm probe:harness` 当作常规验证；它们会安装本仓 bundle、创建临时 profile，并检查 preset/skill 挂载。另一方面，`AGENTS.md` 又要求安装/启用/卸载 bundle、改 preset、创建 schedule 必须获得用户明确授权。双方都没有说明“隔离验证”和“写入用户环境”的边界；P1/P2 缺陷卡的自授权能否触及 preset、bundle 安装或 profile 也不清楚。此前“P1/P2 修理型缺陷可自授权”沿用参考仓做法，本仓只有 `_backlog` 的转述，没有本地决定记录。

## Decision

- 本仓普通源文件（`packages/` 里的 host/client/tools/engine 与 skills 源文件）、测试和文档，在用户任务授权范围内可以修改。P1/P2 缺陷卡的修理型自授权沿用既有用户裁定，并限于这些源文件修复；P0 或触及入口链、门禁与验收合同、文档合同、公共行为、已记录决定的修复仍转 `等人拍板`。
- 修改仓库内 preset 声明文件（`packages/dsh-deals-butler/presets/*.patch.yml`）必须获得用户明确授权；它是声明，不等同于隔离临时 profile 内的安装/检查。
- 只落在仓库自有 `runtime/harness-home/` 或新建临时 `DSH_HOME` 中的 `setup`/`start`、bundle 安装/启停、临时 profile/preset 检查，以及 `pnpm probe:harness`，属于隔离验证；在已授权任务内可直接执行。
- 对任何已有、共享或全局 DSH profile 的写入——包括通过 `--home ~/.dsh` 新建或 `--reuse-existing`、在其中安装/启停/卸载 bundle、修改其中的 preset/config、手写 profile 文件——必须获得用户明确授权，且只限指定 profile。创建 schedule/定时任务同样需要用户明确授权。`git commit` 只在用户明确要求或任务明确包含提交时做；`git push` 必须单独获得明确授权。
- 上述需要授权的操作不在 P1/P2 自授权范围内；缺陷卡需要这些操作时转 `等人拍板`。
- 参考仓只作历史背景；本仓的现行规则以本 Note、`AGENTS.md` 的操作权限矩阵和 [`_backlog/README.md`](../../../_backlog/README.md) 为准。
- “公共行为”的定义、任务内即时修复规则和矩阵右侧操作的范围以 `AGENTS.md` 的操作权限矩阵为准；本 Note 不另立一套枚举。

## Alternatives considered

**把每次隔离 `setup`/`probe` 都算作需要用户授权的安装。** 会让常规验证每次都要等待批准，与仓库已选定的独立 harness 验证方式冲突；拒绝。

**让 P1/P2 缺陷自授权也能写入已有或共享 profile。** 会把代码修复扩大成用户环境变更，越过不碰用户 DSH 环境的边界；拒绝。

**让 P1/P2 自授权直接修改仓库内 preset 声明。** 会把 agent 能力/边界变更混入缺陷修复，也违背原先“改 preset 需用户授权”的约束；拒绝。skills 源文件与普通源码按上面的隔离条件处理。

**取消缺陷自授权，所有修复都等用户。** 与既有用户裁定和 `_backlog` 缺陷通道矛盾；拒绝。

## Consequences

独立的临时 harness 与 `runtime/harness-home` 可以照常用于安装、启动和探针验证；写入共享、已有或全局 profile，以及调度、推送，仍需用户决定。P1/P2 缺陷卡若需要这些操作，会在 `等人拍板` 等待。长期看，授权边界集中在 `AGENTS.md` 的操作权限矩阵；修改它需要新的用户决定，不能在缺陷卡里静默放宽。
