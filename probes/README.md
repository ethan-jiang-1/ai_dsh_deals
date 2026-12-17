# probes/ · 运行态证据

`probes/` 放可复跑的运行态探针与取证脚本，产出事实、日志或截图。仓库交付是否合格仍由 [checks/](../checks/README.md) 的静态门禁和人工验收判断；探针的退出码只表示这一次取证是否成功，不替代整体验收。

## 已有探针

- [harness-smoke.ts](harness-smoke.ts)：创建临时 `DSH_HOME` 与专用 profile，经 `tools/harness.ts setup` 安装本仓 bundle 和 [harness-preset-probe](harness-preset-probe/)；检查 `--dump-config`、安装后的包目录、Web 启动、Host `agentPresets.list()`、`deals` generation 的 scope 里的 `ctx.skills.list()` 与 `ctx.tools.getAll()`；断言随包 skill 全部发现、`deals_*` 与只读/技能/schedule/ask-user 工具可见、write/edit/bash 等不可见；同时在临时项目/用户 root 放入诱饵 skill，确认 `includeDefaultRoots: false` 不泄漏默认来源。需要本机已安装 DSH；不触碰仓库 `runtime/`、真实用户 DSH home 或任何已有 profile。默认清理临时目录；`--keep` 保留现场，`HARNESS_SMOKE_TIMEOUT_MS` 可调超时。
- [page-smoke.ts](page-smoke.ts)：同一隔离 harness + 临时 Chrome user-data-dir；通过仓库 `tools/harness.ts start` 启动，headless 打开本次 harness 的 URL，先断言首屏直接是 Business butler 首页（不点侧栏）且没有自动登录引导遮挡，再断言本周三问首屏、演示横幅、`2026Q4`、只读边界、数据与口径抽屉、风险展开、证据抽屉与原地打开原文预览，并监测未捕获异常/相关控制台错误/`/deals-butler/` 网络请求（snapshot 与 evidence 200、无失败/4xx）；token 只来自本次 harness 输出并脱敏。设置 `PAGE_SMOKE_SCREENSHOT_DIR=<dir>` 可输出 `01-home.png`、`01-data-drawer.png`、`01-risk-evidence.png`、`03-evidence-original.png` 截图供人工走查。设置 `PAGE_SMOKE_DATA_DIR=<dir>` 可用另一个数据目录（如 xlsx 夹具）跑同一页面检查；设置 `PAGE_SMOKE_SCROLL_DRAWER=1` 可在数据与口径抽屉截图前滚到底部（用于规则警告）。需要本机 DSH 与 Chrome；不改 HOME、不碰个人浏览器配置。它只证明页面能打开、关键状态能渲染/交互，不等于视觉/可用性验收。
- [schedule-smoke.ts](schedule-smoke.ts)：创建临时 `DSH_HOME` 与专用 profile，安装 [schedule-probe](schedule-probe/)；探针通过 Host `sessionController` 创建一个专用 deals 会话，再用 Host `schedule` service 创建三条 weekly RRULE 任务（周一 08:30 钱够不够、周三 08:30 哪单要出事、周五 16:30 报价与条款回看，Asia/Shanghai），核对三条都指向同一会话、下次本地时间正确，随后删除并确认没有活动任务。它不触碰用户 profile；验证的是 Host schedule service 与目标/时间语义，不是模型主动创建任务的行为。`SCHEDULE_SMOKE_TIMEOUT_MS` 可调超时。
- [harness-preset-probe/](harness-preset-probe/)：只被 smoke 临时安装的探针 bundle，每 1.5 秒通过 Host API 打印 preset roster，并读取当前 DSH generation scope 打印 skill catalog 与工具清单；不是业务插件。它读取当前 0.3.0-rc.2 的内部 scope 字段做只读验证，DSH 升级后若结构变化应更新探针。
- [schedule-probe/](schedule-probe/)：只被 schedule-smoke 临时安装的探针 bundle；仅在 `DEALS_SCHEDULE_PROBE=1` 时创建一个专用 deals 会话、三条周提醒并打印结果，然后删除任务；不是业务插件。

运行：`pnpm probe:harness`、`pnpm probe:page`、`pnpm probe:schedule`（首次先 `pnpm install`；这些脚本会先 `pnpm build`，Node 直接执行 TypeScript 探针）。它们不验证浏览器像素、真模型回合或真实业务数据；这些仍需真实 Web/模型观察并在验证记录里标明未做。
