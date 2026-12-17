# 验证记录

> 2026-12-17 的框架交付验证。这里只记实际跑过的证据与没跑到的边界；详细检查逻辑见 `checks/verify.mjs` 与各测试文件。

## 自动检查

| 检查 | 命令 | 结果 |
|---|---|---|
| 引擎/工具/客户端/路由/门禁守卫测试 | `pnpm test` | 31 项通过（Node 内置测试运行器） |
| 目录布局、YAML patch 解析与结构、preset、自动发现 skills、locale、图标、链接、Agent Notes、backlog | `pnpm verify` | 5 篇 Agent Note、10 张 issue、10 个 method 通过 |
| Agent Note 生命周期/类别/头部/章节 | `pnpm notes:verify` | 通过（5 篇 implemented） |
| 临时 `DSH_HOME` 的安装、导出、启动与 preset 挂载 | `pnpm probe:harness` | 通过（`deals` preset `broken: null`） |
| 演示三问终端输出 | `node tools/demo.mjs --asOf 2026-12-17` | 输出目标/缺口、四个风险商机、报价判断与必须谈的条款 |

测试覆盖：

- CSV 引号/换行/BOM/行号、金额分/基点解析与舍入、安全整数边界。
- M1 演示数字、缺口候选、周环比、回款、缺文件时不编数字。
- M2 演示风险、原文校验降级、健康度、待核实商机。
- M5 四类成本、真实毛利、底线价/目标价、敏感性、历史偏差、必须谈的条款与能接路径。
- 本地快照写入/不覆盖/不把自己当上周基线。
- 工具注册、参数边界、工作区外 `dataDir` 拒绝。
- 风险登记表、由登记表数量推导的阈值上限与规则域校验。
- harness 拒绝 shipped/既有 profile、不覆盖不完整 profile 目录，以及 `start` 默认/显式 `DEALS_DATA_DIR`。
- 客户端模块在测试沙箱内注册 `main:deals` 与 `sidebar.panellist:deals`，确认界面文本 key 在 en/zh 字典中；纯 view-model 覆盖商机表缺失/空、全未知、无已发现风险和“已证实风险优先”的主风险选择。
- Host 路由的 owner 校验、GET 快照、非法日期、数据目录缺失处理。

## 当前 Web profile 的状态

开发早期为了验证注册形态，曾用 `plugin_manager` 把本 bundle 临时装进当前 `web` profile。用户明确要求：这是插件，插件必须提供自己的独立 harness，不能触碰全局 DSH；因此已执行 `plugin_manager remove_bundle @local/dsh-deals-butler`。结果：

- `web` profile 的 `package.json` 已不再引用本 bundle；
- DSH 对卸载返回 `restart-required`（运行中的进程可能仍保留旧注册，需重启 DSH 才会完全消失）；
- 没有在未获授权的 profile 里留下本 bundle。

交付形态不是向全局 `web` profile 安装，而是仓库根的 `tools/harness.mjs`：默认建立隔离的 `runtime/harness-home/`（独立 `DSH_HOME`）与专用 `business-butler` profile，再安装本包。

## 独立 harness 的安装、启动与 preset 挂载

在临时 `DSH_HOME` 上验证（不涉及当前全局 profile）。现在由 [probes/harness-smoke.mjs](../probes/harness-smoke.mjs) 一条命令复跑：

1. 脚本用 `tools/harness.mjs setup --home <temp> --profile business-butler-smoke` 从 shipped `web` 模板建 profile，安装本仓 bundle 与 [probes/harness-preset-probe](../probes/harness-preset-probe/package.json)。
2. `--dump-config` 出现 `deals-butler`、`preset-deals`、`deals-tools` 与探针行；安装副本里有 `presets/deals/skills/`。
3. 以 `--no-open --port 0` 启动，进程输出 `dsh web: http://127.0.0.1:<port>/?token=…`，无激活/模块加载错误。
4. 探针每 1.5 秒调用 Host `agentPresets.list()`；输出包含 `{"id":"deals","name":"生意管家","broken":null}`，证明 preset 子插件（只读 fs、skills、schedule、ask-user、`deals-*` 工具、compaction）挂载审计通过。
5. 临时 home、探针、日志与 token 均被删除/不打印。

本轮跑过 `pnpm probe:harness`，结果为 `harness-smoke: ok — isolated setup, dump-config, Web startup and preset mount (deals broken:null)`。

## 没有验证到的边界

- **页面实际视觉**：当前环境没有浏览器控制，未对三问首页做截图、浅色/深色或窄屏视觉走查；只验证了客户端模块在测试沙箱中的 slot 注册与字典检查。页面样式以主题 token 编写，但这不等于视觉已验证。
- **通过已认证浏览器 cookie 请求 `/deals-butler/snapshot`**：路由处理函数由单测覆盖，Host 插件行 active；没有用浏览器会话实际 GET 该路由。
- **模型在 business preset 中的真实对话**：preset 挂载成功、工具注册存在，但没有执行真实模型回合（本任务没有要求消耗模型凭据做验收，且没有浏览器控制）。模型是否遵守 skills 的措辞规则仍需真实会话观察。
- **真实业务数据**：演示数据是合成的；真实 Excel/CSV、财务口径与权限未验证。
- **跨 DSH 版本**：只在运行中的 `0.3.0-rc.2` 及其安装检查上验证；后续 0.3.x/0.4 版本需要重新验证。

## 复跑方式

```sh
pnpm install                    # 根 devDependency：YAML 解析门禁（插件运行时无依赖）
pnpm check                      # test + verify
pnpm test
pnpm verify
pnpm probe:harness              # 需要已安装 DSH；用临时 DSH_HOME 验证安装/启动/preset 挂载
node tools/demo.mjs --asOf 2026-12-17
```

独立 harness 的建立/启动/preset 挂载由 `pnpm probe:harness` 复跑，不包含在 `pnpm verify` 中（需要真实 DSH）；后续改 bundle 清单、preset、skills 或工具目录时重跑。浏览器像素、真模型会话和真实业务数据仍需另验；无浏览器控制时如实记录「未做视觉验证」。
