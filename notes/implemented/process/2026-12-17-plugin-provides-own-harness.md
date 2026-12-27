# Agent Note: 插件交付自己的 harness，不碰全局 DSH

Status: implemented

## Problem

开发早期为了验证注册形态，把 bundle 装进了当前 Web profile，结果「生意管家」出现在全局 DSH 里。产品不是给现有 DSH 打个补丁，而是一个装好后应当启动自己完整 harness 的插件；它不应该注册到全局 DSH，也不应该在未安装时出现。安装就要生效，不安装就不应存在。

## Decision

插件本体仍是自包含的 `packages/dsh-deals-butler` bundle。默认交付方式在仓库根 `tools/harness/harness.ts`：使用仓库内 `runtime/harness-home/` 作为独立 `DSH_HOME`，从 shipped `web` 模板建专用 `business-butler` profile，再把本仓插件装进该 profile；`start` 启动这个完整 Web harness。默认不读写全局 DSH profile，不把插件装进全局 `web` profile。

需要复用已有模型登录态时，可以显式传 `--home ~/.dsh`，并给一个尚不存在的专用 profile 名；脚本只会在其中新建。若共享 home 中目标 profile 已存在，脚本默认拒绝，只有显式 `--reuse-existing` 才允许加装；shipped profile 始终拒绝。开发验证使用临时 `DSH_HOME` 或专用 profile，结束后清理。

此前错误装进全局 Web profile 的 bundle 已移除；运行中的 DSH 需要重启才能完全卸载旧注册。

## Alternatives considered

**直接安装到全局 `web` profile。** 开发时最方便，但把产品混进开发者的全局 DSH，正是用户明确拒绝的；拒绝。

**默认把专用 profile 建在全局 DSH home 里。** 能复用登录态，但默认会触碰全局状态；改为显式 `--home` 才这样做。

**只交付 bundle 和安装说明，不做独立 harness 启动路径。** 插件可安装，但用户得不到一个「装完就能启动的完整 harness」；拒绝。

**复制一份 DSH 运行时进仓库。** 维护成本高，也没有必要；仍使用已安装的 DSH 来启动隔离 harness。

## Consequences

默认 harness 是仓库内 `runtime/harness-home/`；`runtime/` 除 README 外已 gitignored。它包含会话与登录数据，不能提交，也不应当作可分享的交付物。

本仓更新后要在 harness 里再跑一次 `setup`。本地 `file:` 安装会链接仓库 checkout（可能由 pnpm 做符号/硬链接），但新增或删除文件、profile 组合变化和运行中进程的加载状态都不可靠；重跑 `setup`、重启并在新会话验证是稳妥流程。

独立 harness 默认使用自己的登录态；需要复用全局登录时用显式 `--home`。全局 `web` profile 保持干净，插件不出现在那里。

插件自身的 Host 路由、client 面板、preset、工具和 skills 仍然只在被安装的那个 profile 里生效；这个边界由安装目标决定，不写进全局 DSH。
