# probes/ · 运行态证据

`probes/` 放可复跑的运行态探针与取证脚本，产出事实、日志或截图。仓库交付是否合格仍由 [checks/](../checks/README.md) 的静态门禁和人工验收判断；探针的退出码只表示这一次取证是否成功，不替代整体验收。

## 已有探针

- [harness-smoke.mjs](harness-smoke.mjs)：创建临时 `DSH_HOME` 与专用 profile，经 `tools/harness.mjs setup` 安装本仓 bundle 和 [harness-preset-probe](harness-preset-probe/)；检查 `--dump-config`、安装后的包目录、Web 启动、Host `agentPresets.list()`，并在 `deals` generation 的 scope 里调用 `ctx.skills.list()`，确认安装后的 DSH 能发现全部随包 skill；同时在临时项目/用户 root 放入诱饵 skill，确认 `includeDefaultRoots: false` 不泄漏默认来源。需要本机已安装 DSH；不触碰仓库 `runtime/`、真实用户 DSH home 或任何已有 profile。默认清理临时目录；`--keep` 保留现场，`HARNESS_SMOKE_TIMEOUT_MS` 可调超时。
- [harness-preset-probe/](harness-preset-probe/)：只被 smoke 临时安装的探针 bundle，每 1.5 秒通过 Host API 打印 preset roster，并读取当前 DSH generation scope 打印 skill catalog；不是业务插件。它读取当前 0.3.0-rc.2 的内部 scope 字段做只读验证，DSH 升级后若结构变化应更新探针。

运行：`pnpm probe:harness`（首次开发门禁仍要先 `pnpm install`，但探针自身不需要根 devDependencies）。它不验证浏览器像素、真模型回合或真实业务数据；这些仍需真实 Web/模型观察并在验证记录里标明未做。
