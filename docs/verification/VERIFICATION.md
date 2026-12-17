# 验证记录

> 2026-12-17 的验证快照（框架交付 + 流程/门禁加固；不是实时指标，计数以复跑命令输出为准）。这里只记实际跑过的证据与没跑到的边界；详细检查逻辑见 [checks/verify.mjs](../../checks/verify.mjs) 与各测试文件。

## 自动检查

| 检查 | 命令 | 结果 |
|---|---|---|
| 引擎/工具/客户端/路由/门禁守卫/组件渲染测试 | `pnpm test` | 58 项通过（Node 内置测试运行器） |
| 目录布局、YAML patch 解析与结构、preset、skills、dev skills、根 AGENTS 行数/大小、必备子目录 AGENTS、ROADMAP 待落地计数、索引镜像、locale、图标、链接、Agent Notes、backlog、被跟踪文件卫生 | `pnpm verify` | 8 篇 Agent Note（7 implemented + 1 proposed）、14 张 issue（活跃 10 + 归档 4）、0 个 bug、11 个 method 通过 |
| Agent Note 生命周期/类别/头部/章节 | `pnpm notes:verify` | 通过（8 篇：7 implemented、1 proposed） |
| 门禁反例自检（repo 级） | `pnpm gate:negative` | 4 个临时副本反例都被拒绝（ROADMAP 计数、根 AGENTS 行数、外部 import、agent-instructions）；backlog/notes 反例在 `tests/checks/` |
| 临时 `DSH_HOME` 的安装、导出、启动、preset 挂载、实时 skill 发现、preset 工具可见性与默认 root 隔离 | `pnpm probe:harness` | 通过（`deals` preset `broken: null`；预设 scope 列出全部随包 skill，来源 `custom`/`filesystem`；`deals_*` 与只读/技能/schedule/ask-user 工具可见，write/edit/bash 等不可见；项目/用户 root 诱饵未泄漏） |
| 隔离 harness 的真实页面探针 | `pnpm probe:page` | 通过（临时 Chrome profile 打开页面，Business butler 面板渲染，演示快照加载；仅页面渲染，不是视觉/可用性验收） |
| 演示三问终端输出 | `node tools/demo.mjs --asOf 2026-12-17` | 输出目标/缺口、四个风险商机、报价判断与必须谈的条款 |

`pnpm check` = `pnpm test` + `pnpm verify` + `pnpm gate:negative`。`probe:harness`/`probe:page` 需要 DSH（页面探针还需要 Chrome），不在 `pnpm check` 里；改 bundle 清单、preset、skills、工具或页面后重跑。

测试覆盖范围与测试文件分工见 [tests/README.md](../../tests/README.md)。本次新增的门禁回归：backlog 合成夹具（issue/bug 状态、落地记录、`issue-evidence`、`fix-evidence`、审查、BUG 取号、去向 live link）、Agent Note 合成夹具（缺失章节、提案期标题、未知类别）、被跟踪文件卫生（`node_modules`/`runtime`/日志/凭据/生成物）、模块说明符扫描。`pnpm test` 共 58 项。

- 测试发现使用 `node --test "tests/**/*.test.js"`；在 `tests/` 根临时放一个会失败的测试会被执行并使 `pnpm test` 失败（哨兵已移除）。
- 门禁反证：`pnpm gate:negative` 会在临时副本里把 ROADMAP 的 `待落地` 计数改错、把根 `AGENTS.md` 行数撑破、向 bundle 注入外部 `import`、给 preset 补挂 `agent-instructions`，确认 `pnpm verify` 失败；脚本在副本内恢复并清理，不改工作树。它不再 mutate 某张活跃卡或某一行索引。

## 独立 harness 的历史边界

开发早期曾为验证注册形态，把 bundle 临时装进全局 `web` profile，随后用 `plugin_manager remove_bundle @local/dsh-deals-butler` 卸载并清理。那是历史操作；当前交付形态是仓库根 `tools/harness.mjs` 提供的独立 harness，不依赖全局 profile。历史与长期决定见 [插件交付自己的 harness](../../notes/implemented/process/2026-12-17-plugin-provides-own-harness.md)。

## 独立 harness 的安装、启动、preset、skill 与工具发现

在临时 `DSH_HOME` 上验证（不涉及当前全局 profile）。现在由 [probes/harness-smoke.mjs](../../probes/harness-smoke.mjs) 一条命令复跑：

1. 脚本用 `tools/harness.mjs setup --home <temp> --profile business-butler-smoke` 从 shipped `web` 模板建 profile，安装本仓 bundle 与 [probes/harness-preset-probe](../../probes/harness-preset-probe/package.json)。
2. `--dump-config` 出现 `deals-butler`、`preset-deals`、`deals-tools` 与探针行；安装后的包目录里有 `presets/deals/skills/`。
3. 以 `--no-open --port 0` 启动，进程输出 `dsh web: http://127.0.0.1:<port>/?token=…`，无激活/模块加载错误。
4. 探针每 1.5 秒调用 Host `agentPresets.list()`；输出包含 `{"id":"deals","name":"生意管家","broken":null}`，证明 preset 子插件（只读 fs、skills、schedule、ask-user、`deals-*` 工具、compaction）挂载审计通过。
5. 探针读取 `deals` generation 的 scope，调用 `ctx.skills.list({ scope, cwd })`；断言安装后的 DSH 实际列出源目录中的全部 skill（`custom`/`filesystem`），且 `custom` 集合与源目录一致。smoke 还在临时项目与用户 root 放入诱饵 skill；断言它们不出现在这个 scope，验证 `includeDefaultRoots: false` 的默认来源隔离。
6. 探针调用 `ctx.tools.getAll(scope)`，断言 `deals_*`、`read`、`glob`、`grep`、`skill`、`schedule_*`、`ask_user_question` 可见，`write`/`edit`/`apply_patch`/`read_image`/`bash`/`run_code` 不可见。
7. 临时 home、探针、日志与 token 均被删除/不打印。

这次验证跑过 `pnpm probe:harness`，结果为 `harness-smoke: ok — isolated setup, dump-config, Web startup, preset mount, live skill discovery, preset tool visibility and default-root isolation (deals broken:null, 4 skills)`。

## 隔离 harness 的真实页面探针

[probes/page-smoke.mjs](../../probes/page-smoke.mjs)（`pnpm probe:page`）在临时 `DSH_HOME`/专用 profile 上启动 Web，用临时 Chrome user-data-dir 打开本次 harness 的 URL；它点击预览提示的 Continue、打开 Business butler 侧栏面板，断言页面出现三问、季度 `2026Q4` 和只读边界，并检查未捕获异常/相关控制台错误。token 来自本次 harness 输出并脱敏，不搜索用户浏览器、不改 HOME、不碰全局 profile。

这次跑过 `pnpm probe:page`，结果为 `page-smoke: ok — isolated harness page opened, Business butler panel rendered, demo snapshot loaded (page render only; visual design still needs a human/browser checklist)`。

它证明：隔离安装后页面能打开、client 面板能注册/渲染、Host 快照在该认证页面会话里能读到。它不证明：视觉设计、浅/深色、窄屏、键盘/焦点可用性、真实模型回合、真实业务数据。

## 没有验证到的边界

- **页面实际视觉**：`pnpm probe:page` 证明页面能打开并渲染，不等于视觉走查；还没有人工对浅色/深色、窄屏、间距、焦点和键盘做检查。页面样式以主题 token 编写，检查单见下文。
- **已认证 Host 路由的单独 GET/HEAD**：页面探针通过认证页面让面板加载了 `/deals-butler/snapshot`，说明该浏览器会话能读到演示快照；没有单独用 cookie 发起 GET/HEAD 的测试。
- **模型在 business preset 中的真实对话**：preset 挂载成功、工具可见，但没有执行真实模型回合。模型是否遵守 skills 的措辞规则仍需真实会话观察。
- **真实业务数据**：演示数据是合成的；真实 Excel/CSV、财务口径与权限未验证。
- **跨 DSH 版本**：只在运行中的 `0.3.0-rc.2` 及其安装检查上验证；后续 0.3.x/0.4 版本需要重新验证。
- **只读 fs 的读取范围**：通用 `read`/`glob`/`grep` 是只读但宿主可达，V0.1 没有工作区读取隔离；只有 `deals_*` 的 `dataDir` 受限。探针只验证技能/工具来源隔离，不能证明通用 fs 读取不会越出工作区；真实会话仍可能出现提示注入诱使读取工作区外的文件。
- **Plugin Manager 元数据/图标渲染**：`pnpm verify` 只检查 locale 标题/描述字段与 icon SVG 结构，没有在真实浏览器中观察 Plugin Manager 的标题、描述、图标或中英文切换；这些渲染面仍未验证。
- **工作区说明是否进入角色指令**：没有执行真实模型回合来证明工作区 `AGENTS.md`/`CLAUDE.md` 不会进入老板会话的指令面；当前依据是 preset 不挂 `agent-instructions`、DSH web 模板的基座行设为 disabled，且 `pnpm verify` 与 `pnpm gate:negative` 会拒绝 preset 补挂。升级 DSH 后需要重新核对。
- **`pnpm probe:harness` 的边界**：它验证临时安装、preset 挂载、实时 skill 发现、preset 工具可见性与默认 root 诱饵隔离；不执行客户端渲染、不跑真实模型、不读真实业务数据。页面渲染由 `pnpm probe:page` 覆盖；视觉/可用性仍需人工。
- **`pnpm probe:page` 的边界**：它需要本机 DSH 与 Chrome；在无 Chrome 或 CI 环境中会失败，不是 `pnpm check` 的一部分；它只走演示数据与英文默认 UI，不覆盖中文、浅/深色、窄屏、刷新失败、空目录等状态。

## 复跑方式

```sh
pnpm install                    # 根 devDependencies：YAML 门禁、React/ReactDOM 组件测试（插件运行时无依赖）
pnpm check                      # test + verify + gate-negative
pnpm test
pnpm verify
pnpm gate:negative              # repo 级门禁反例；backlog/notes 反例在 tests/checks/
pnpm probe:harness              # 需要已安装 DSH；临时 DSH_HOME 的安装/启动/preset/工具/skill 发现
pnpm probe:page                 # 需要 DSH 与 Chrome；隔离 harness + 临时 Chrome profile 的页面渲染探针
node tools/demo.mjs --asOf 2026-12-17
```

独立 harness 的建立/启动/preset/工具/skill 发现由 `pnpm probe:harness` 复跑，页面渲染由 `pnpm probe:page` 复跑；两者不包含在 `pnpm verify` 中。浏览器像素、真模型会话和真实业务数据仍需另验；没有人工视觉走查时如实记录「视觉未验证」。

## 首页浏览器检查单

> 人工视觉走查仍按下面执行。`pnpm probe:page` 是隔离 harness 的页面渲染探针，不是视觉验证；`pnpm test` 的 ReactDOMServer 测试和测试沙箱注册检查也不是视觉验证。人工检查使用已有的认证页面/浏览器；`pnpm probe:page` 只使用隔离 harness 与临时 Chrome profile，不碰个人浏览器配置、不改 HOME、不读个人浏览器配置；不要在记录里写入 token。

前置：`node tools/harness.mjs setup`，需要时设置 `DEALS_DATA_DIR=/absolute/path/to/公司/生意管家`，再 `node tools/harness.mjs start`；在打印的本机 URL 中打开页面。为缺表/空目录场景准备一个临时数据副本，不要改仓库夹具。可先跑 `pnpm probe:page` 确认隔离 harness 下页面能渲染；它不替代下面的视觉检查。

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

当前结论：隔离 harness 的页面渲染探针通过；人工视觉走查（浅/深色、窄屏、焦点/键盘、空态/失败态截图）尚未执行，因此视觉结论仍是「未验证」。
