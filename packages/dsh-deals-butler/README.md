# 生意管家 · DSH bundle

把老板文件夹里的商机表、合同、回款、互动态、信号和报价单，算成三个入口问题：**钱够不够、哪单要出事、这笔报价能不能接**。每条判断带出处与置信度；只读，不写回业务系统。

> 本包应装进它自己的 harness/profile，不应注册到全局 DSH 或现有 `web` profile。仓库根提供 `pnpm harness setup` / `pnpm start`：它会建立隔离的 `DSH_HOME` 与专用 profile，再安装本包；启动不自动打开浏览器，URL 首屏直接是生意管家首页。源码全部是 TypeScript；DSH 加载的 JS 由 `pnpm build` 生成到 `lib/`。

## 装好后有什么

- **「生意管家」首页**（启动时默认选中，也可从侧栏打开）：本周三问简报。它读取 Host 端 `/deals-butler/snapshot` 的只读结果，答案先行，细节按需展开；目标/已签/高置信在途/缺口、风险商机、报价真实毛利与必须谈的条款在简报里，证据和数据与口径在抽屉里。演示数据由 Host 的显式事实标记。
- **agent preset「生意管家」**（新建会话时选择）：只读 fs、skill 加载、schedule、ask-user，以及 `deals_*` 工具。
- **工具**：`deals_scan`（数据可用性）、`deals_overview`（M1）、`deals_health`（M2）、`deals_quote`（M5 账表报价）、`deals_analyze_deal`（V6.1 多单型经济研判，支持从合并蓝图注入可选阈值）、`deals_archetypes`（6+1 显性商业形态蓝图/工作流查询、预演与零模型 MOQ 压力扫盘）、`deals_audit_workflow`（显性多角色协作核查与宿主确定性门禁/算账）、`deals_snapshot`（记录本地周快照）。
- **skills**：周检、风险分诊、报价谈判、数据契约。技能正文按需加载；名称与截断描述会在首个请求前作为持久 catalog 消息出现，因此要控制数量和描述长度。
- owner-only、只读、不接受路径参数的 Host 路由：`/deals-butler/snapshot` 与按 `evidenceId` 读取原文的 `/deals-butler/evidence`。

## 包内结构

`src/` 是仓库中的 TypeScript 源码；`pnpm build` 用 `tsconfig.build.json` 编译到 gitignored 的 `lib/`，包清单的 `main`/`exports` 指向 `lib/`，发布暂存也带 `lib/`。运行时不依赖外部 npm 包。

```text
cordis.patch.yml          Host 共享行
presets/deals.patch.yml   agent preset 行
presets/deals/skills/     角色独占 skills
archetypes/               6+1 类显性商业形态蓝图（MAP/schema/样例/轻工作流）
tsconfig.build.json       TypeScript 构建配置（src → lib）
lib/                      编译产物（gitignored；DSH 加载）
src/host/index.ts         Host 路由
src/client/index.ts       三问首页
src/tools/                工具适配与渲染
src/engine/               确定性引擎
```

## 用之前要准备什么

1. 有一个装着 `生意管家/` 的工作区或目录。会话工具与首页都读 `DEALS_DATA_DIR`（会话工具优先级：显式 `dataDir` → preset `deals-tools` 行 `config.dataDir` → `DEALS_DATA_DIR` → 会话工作区 `生意管家/`）；首页还接受 Host `deals-butler` 行的 `dataDir`。独立 harness 的 `start` 会在未设置 `DEALS_DATA_DIR` 时指向仓库演示目录并设置 `DEALS_DEMO=1`；其他启动方式请显式设置，否则不保证能找到演示目录。演示标记只由 Host `config.demo` 或 `DEALS_DEMO` 提供，不按路径猜。
2. 按 L0 数据合同放好 CSV 或同名 `.xlsx`/JSON 文件：`销售/`、`报价/`、`快照/`、`原始资料/` 与可选的 `规则.json`。L1 会议纪要/邮件导出放在 `原始资料/L1/`（`.md`/`.txt`，可选 frontmatter），由引擎只读派生信号/互动。完整表头、xlsx 支持矩阵与 L1 格式在仓库的 `docs/design/DATA-CONTRACT.md`。
3. 选「生意管家」agent preset 的新会话使用。工具只在该 preset 内注册，普通 coding/chat 会话看不到它们。

演示数据可以在仓库的 `deals-workspace/生意管家/` 找到；终端可用 `node tools/deals/demo.ts --asOf 2026-12-17` 先看结果。

## 边界

- V0.1 只读、只判断：不写 CRM/财务/邮箱，不发邮件，不生成对外报价/投标文件；schedule 工具只在用户明确要求时创建或修改定时任务。
- 通用 `read`/`glob`/`grep` 由 preset 的 `deals-tools` 守卫限制在当前会话工作区内；写工具调用会被拒绝。`deals_*` 的 `dataDir` 另有工作区校验。
- AI/LLM 工具的唯一写动作是 `deals_snapshot` 写入数据目录下的 `快照/YYYY-MM-DD.json`；另有老板在后台工作室显式点击触发的 owner-only Host POST（`/deals-butler/archetype-override`、`/reset`）写 `<dataDir>/定制叠加/archetypes/`，AI 工具不能调用。
- 数字由 `src/engine/` 里的代码用整数分/基点计算；模型只调用与解释。
- 原始风险证据必须能在 `来源文件` 中校验到原文摘录；校验不过就只能标「待核实」。
- 当前数据入口是 CSV、同名 `.xlsx`（受限，见数据合同支持矩阵）、JSON、Markdown，以及 `原始资料/L1/` 的本地只读导出；邮箱/飞书连接器等仍是后续 backlog。
- 面板在证据抽屉里展示摘录、出处与核对状态，并可原地打开文档全文、表格原行或快照条目；原文读取失败会说明原因，不提供任意路径读取。`pnpm probe:page` 在隔离 harness 下确认启动首屏直接是生意管家首页并检查简报/抽屉/原文预览关键状态，视觉/可用性仍需人工按 [浏览器检查单](../../docs/verification/VERIFICATION.md#首页浏览器检查单) 观察。

## 自检

仓库根目录：

```sh
pnpm install
pnpm typecheck
pnpm build
pnpm test
pnpm verify
```

`pnpm test` 先编译插件/探针，再覆盖仓库 `tests/` 下的 CSV、金额/比例、M1/M2/M5、原文校验降级、周快照、工具参数边界与客户端视图/组件渲染；`pnpm verify` 检查目录布局、bundle/preset、skills 源目录、locale、图标、client 边界、TypeScript-only、链接、Agent Notes 与 backlog。真实 harness 的 preset 与 skill 发现由根目录 `pnpm probe:harness` 验证。
