# 验证记录

> 2026-12-17 的框架交付验证快照（不是实时指标；计数以复跑命令输出为准）。这里只记实际跑过的证据与没跑到的边界；详细检查逻辑见 `checks/verify.mjs` 与各测试文件。

## 自动检查

| 检查 | 命令 | 结果 |
|---|---|---|
| 引擎/工具/客户端/路由/门禁守卫/组件渲染测试 | `pnpm test` | 39 项通过（Node 内置测试运行器） |
| 目录布局、YAML patch 解析与结构、preset、skills 源目录/frontmatter、ROADMAP 待落地计数、索引镜像、locale、图标、链接、Agent Notes、backlog | `pnpm verify` | 6 篇 Agent Note、10 张 issue（活跃 8 + 归档 2）、10 个 method 通过 |
| Agent Note 生命周期/类别/头部/章节 | `pnpm notes:verify` | 通过（6 篇 implemented） |
| 门禁反例自检 | `pnpm gate:negative` | 5 个临时副本反例都被拒绝（ROADMAP 计数、issue 索引、活跃结论倾向、外部 import、agent-instructions） |
| 临时 `DSH_HOME` 的安装、导出、启动、preset 挂载、实时 skill 发现与默认 root 隔离 | `pnpm probe:harness` | 通过（`deals` preset `broken: null`；预设 scope 列出全部随包 skill，来源 `custom`/`filesystem`；项目/用户 root 诱饵未泄漏） |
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
- 客户端模块在测试沙箱内注册 `main:deals` 与 `sidebar.panellist:deals`，确认界面文本 key 在 en/zh 字典中；纯 view-model 覆盖商机表缺失/空、全未知、无已发现风险和“已证实风险优先”的主风险选择；ReactDOMServer 组件渲染覆盖刷新失败、非法快照、空数据目录、缺失商机表、待核实风险、健康空态和主风险顺序。
- Host 只读 resource 的 owner 校验、快照、非法日期、数据目录缺失处理。
- 模块说明符扫描的单元测试覆盖静态/副作用/动态 import、require、相对路径和内置模块；客户端仅对共享模块表中的 `react` 豁免。
- 测试发现使用 `node --test "tests/**/*.test.js"`；在 `tests/` 根临时放一个会失败的测试会被执行并使 `pnpm test` 失败（哨兵已移除）。
- 门禁反证：`pnpm gate:negative` 会在临时副本里把 ROADMAP 的 `待落地` 计数改错、把 `_backlog/issues/README.md` 的索引状态改错、把活跃卡改成出口结论倾向、向 bundle 注入外部 `import`、给 preset 补挂 `agent-instructions`，确认 `pnpm verify` / `pnpm backlog:verify` 分别失败；脚本在副本内恢复并清理，不改工作树。

## 独立 harness 的历史边界

开发早期曾为验证注册形态，把 bundle 临时装进全局 `web` profile，随后用 `plugin_manager remove_bundle @local/dsh-deals-butler` 卸载并清理。那是历史操作；当前交付形态是仓库根 `tools/harness.mjs` 提供的独立 harness，不依赖全局 profile。历史与长期决定见 [插件交付自己的 harness](../notes/implemented/process/2026-12-17-plugin-provides-own-harness.md)。

## 独立 harness 的安装、启动、preset 与 skill 发现

在临时 `DSH_HOME` 上验证（不涉及当前全局 profile）。现在由 [probes/harness-smoke.mjs](../probes/harness-smoke.mjs) 一条命令复跑：

1. 脚本用 `tools/harness.mjs setup --home <temp> --profile business-butler-smoke` 从 shipped `web` 模板建 profile，安装本仓 bundle 与 [probes/harness-preset-probe](../probes/harness-preset-probe/package.json)。
2. `--dump-config` 出现 `deals-butler`、`preset-deals`、`deals-tools` 与探针行；安装后的包目录里有 `presets/deals/skills/`。
3. 以 `--no-open --port 0` 启动，进程输出 `dsh web: http://127.0.0.1:<port>/?token=…`，无激活/模块加载错误。
4. 探针每 1.5 秒调用 Host `agentPresets.list()`；输出包含 `{"id":"deals","name":"生意管家","broken":null}`，证明 preset 子插件（只读 fs、skills、schedule、ask-user、`deals-*` 工具、compaction）挂载审计通过。
5. 探针读取 `deals` generation 的 scope，调用 `ctx.skills.list({ scope, cwd })`；断言安装后的 DSH 实际列出源目录中的全部 skill（`custom`/`filesystem`），且 `custom` 集合与源目录一致。smoke 还在临时项目与用户 root 放入诱饵 skill；断言它们不出现在这个 scope，验证 `includeDefaultRoots: false` 的默认来源隔离。
6. 临时 home、探针、日志与 token 均被删除/不打印。

这次验证跑过 `pnpm probe:harness`，结果为 `harness-smoke: ok — isolated setup, dump-config, Web startup, preset mount, live skill discovery and default-root isolation (deals broken:null, 4 skills)`。

## 没有验证到的边界

- **页面实际视觉**：当前环境没有浏览器控制，未对三问首页做截图、浅色/深色或窄屏视觉走查；组件渲染测试和测试沙箱检查不等于视觉已验证。页面样式以主题 token 编写，真实页面的检查单见下文。
- **通过已认证浏览器 cookie 请求 `/deals-butler/snapshot`**：路由处理函数由单测覆盖，Host 插件行 active；没有用浏览器会话实际请求该只读 resource（GET/HEAD）。
- **模型在 business preset 中的真实对话**：preset 挂载成功、工具注册存在，但没有执行真实模型回合（本任务没有要求消耗模型凭据做验收，且没有浏览器控制）。模型是否遵守 skills 的措辞规则仍需真实会话观察。
- **真实业务数据**：演示数据是合成的；真实 Excel/CSV、财务口径与权限未验证。
- **跨 DSH 版本**：只在运行中的 `0.3.0-rc.2` 及其安装检查上验证；后续 0.3.x/0.4 版本需要重新验证。
- **只读 fs 的读取范围**：通用 `read`/`glob`/`grep` 是只读但宿主可达，V0.1 没有工作区读取隔离；只有 `deals_*` 的 `dataDir` 受限。探针只验证技能来源隔离，不能证明通用 fs 读取不会越出工作区；真实会话仍可能出现提示注入诱使读取工作区外的文件。
- **Plugin Manager 元数据/图标渲染**：`pnpm verify` 只检查 locale 标题/描述字段与 icon SVG 结构，没有在真实浏览器中观察 Plugin Manager 的标题、描述、图标或中英文切换；这些渲染面仍未验证。
- **工作区说明是否进入角色指令**：没有执行真实模型回合来证明工作区 `AGENTS.md`/`CLAUDE.md` 不会进入老板会话的指令面；当前依据是 preset 不挂 `agent-instructions`、DSH web 模板的基座行设为 disabled，且 `pnpm verify` 与 `pnpm gate:negative` 会拒绝 preset 补挂。升级 DSH 后需要重新核对。
- **`pnpm probe:harness` 的边界**：它验证临时安装、preset 挂载、实时 skill 发现与默认 root 诱饵隔离；不枚举工具清单、不发起已认证的 Host 路由请求、不执行客户端 slot/渲染。工具清单由 `tests/tools/` 覆盖，Host 路由由 `tests/host/` 覆盖，组件逻辑由 `tests/client/` 覆盖；真实页面仍按下方检查单。

## 复跑方式

```sh
pnpm install                    # 根 devDependencies：YAML 门禁、React/ReactDOM 组件测试（插件运行时无依赖）
pnpm check                      # test + verify
pnpm test
pnpm verify
pnpm gate:negative              # 门禁反例可在临时副本复跑
pnpm probe:harness              # 需要已安装 DSH；用临时 DSH_HOME 验证安装/启动/preset 挂载
node tools/demo.mjs --asOf 2026-12-17
```

独立 harness 的建立/启动/preset 挂载与实时 skill 发现由 `pnpm probe:harness` 复跑，不包含在 `pnpm verify` 中（需要真实 DSH）；后续改 bundle 清单、preset、skills 或工具目录时重跑。浏览器像素、真模型会话和真实业务数据仍需另验；无浏览器控制时如实记录「未做视觉验证」。

## 首页浏览器检查单

> 仅在能操作真实浏览器时执行。`pnpm test` 的 ReactDOMServer 测试和测试沙箱注册检查不是页面视觉验证；没有浏览器控制时不要把任何 mock 渲染当作通过。打开已有的认证页面/浏览器，不从 shell 启动另一个浏览器，不改 HOME，不读取个人浏览器配置；不要在记录里写入 token。

前置：`node tools/harness.mjs setup`，需要时设置 `DEALS_DATA_DIR=/absolute/path/to/公司/生意管家`，再 `node tools/harness.mjs start`；在打印的本机 URL 中打开页面。为缺表/空目录场景准备一个临时数据副本，不要改仓库夹具。

另外在 Plugin Manager 中核对本 bundle 的标题、描述、图标和中英文显示；这属于渲染面，不能由 locale/icon 字段检查替代。

1. **入口与基本框架**：侧栏出现「生意管家」；首屏标题、副标题、只读标记、刷新按钮可见；控制台没有 slot 注册或渲染错误。
2. **数据栏**：显示 asOf、季度、生成时间与数据目录；点击刷新不丢失页面。
3. **三问卡片**：钱够不够、哪单要出事、这笔报价能不能接三张卡都在；证据、假设、数据源可以展开。
4. **商机表缺失**：用缺少 `销售/商机表.csv` 的临时数据目录重启；健康卡应说明读不到该表，且不能出现「已读材料中未发现已证实的风险」这句；原先的未知/待核实仍应有说明。
5. **风险状态**：演示数据上确认待核实区可见；有已证实风险的商机把已证实项放在主风险位置，推断/待核实项进入次级列表；无已读商机时不显示「无风险」。
6. **空数据目录**：指向不含 `销售/` 的临时目录重启；页面显示无数据目录/空数据提示，不崩溃。
7. **刷新失败**：在浏览器 DevTools 设为 offline 后点刷新；错误卡出现，报错不会伪装成成功，已有的数据不会被标记为新数据。
8. **主题与视角**：若当前 Web 有浅色/深色切换，两种主题都检查；窄视口下文本和按钮不横向溢出、不被遮挡。没有主题切换时记录不能检查，不默认通过。
9. **记录**：写明日期、DSH 版本、数据目录（不含真实经营数据）、执行过的步骤、结果、截图或观察记录（不含 token）。有未做项就写「未做」，不争辩为已通过。

这次验证环境没有浏览器控制；该检查单尚未执行，因此当前结论仍是「组件逻辑有可复跑测试，页面视觉未验证」。
