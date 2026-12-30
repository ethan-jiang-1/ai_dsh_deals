# 生意管家 · DSH bundle

给老板本人用的只读生意参谋：把散落在文件夹里的商机表、合同、回款、互动态、信号、报价单与会议纪要，呈现为「眼前生意盘」（探索 / 在谈待拍板 / 正在做等回款 / 过去已结），并按需渐进深潜到单子简明账、防自欺报价沙盒、利润拆解桥、6+1 类生意原型多角色联审会签与后台规程工作室。底层仍完整保留「钱够不够、哪单要出事、这笔报价能不能接」确定性算账引擎。

> 本包应装进独立的隔离 harness/profile，不应注册到全局 DSH 或现有 `web` profile。仓库根提供 `pnpm harness setup` / `pnpm start`：它会建立隔离的 `DSH_HOME` 与专用 profile，再安装本包；启动不自动打开浏览器，URL 首屏直接是「眼前生意盘」。源码全部是 TypeScript；DSH 加载的 JS 由 `pnpm build` 生成到 `lib/`。本仓库按 [MIT License](../../LICENSE) 开源，当前以本地构建/暂存包形态分发，未发布至公共 npm registry。

## 装好后有什么

- **「生意管家」眼前生意盘首页**（启动时默认选中，也可从侧栏单锚点打开）：读取 Host 只读路由 `/deals-butler/snapshot`（纯整数分/BigInt 计算），展示今日先盯 3 件事、钱袋子水位、跨季回款时间线与四态生意盘；支持清单/四列看板切换与 Day 0 零表冷启动。
- **单层抽屉与原文溯源**：点击任一商机或合同原地打开简明账抽屉，点「证据」原地进入二级原文视图（高亮摘录与行号出处，零双层叠抽屉）；`Escape` 逐层返回并归还焦点。
- **会话融合与决策研判**：新建会话选「生意管家」preset（只读 fs、随包 skills、schedule、ask-user 与 `deals_*` 工具）；独立壳中会话顶部提供「决策研判」（利润拆解桥 + 三条达线谈判路径，自动收起右栏防重影），右栏 `伴读台` 直达 `本单台账 | 业务资料`。
- **管家设置（V10 后台工作室）**：左栏「眼前生意」正下方直达 3 Tab 满屏面板（资料来源与清单 / 生意规矩 / 高级接入），集中管理本地与远端只读来源（含一键同步与一键撤回）、按百分比调整 6+1 类生意原型阈值与检查 6 条局部性优先 v2 多角色流水线，以及「高级接入」下的真实只读 MCP 连接向导与 4 子页 IT 防火墙控制台。
- **8 个工具**：`deals_scan`（数据可用性）、`deals_overview`（总览）、`deals_health`（体检）、`deals_quote`（账表报价）、`deals_analyze_deal`（6+1 单型经济研判）、`deals_archetypes`（蓝图/流程查询、预演与零模型 MOQ 压力扫盘）、`deals_audit_workflow`（多角色协作核查与宿主确定性门禁）、`deals_snapshot`（记录本地周快照）。
- **skills**：周检、风险分诊、报价谈判、数据契约（按需加载正文，控制目录长度）。
- **owner-only Host 路由（3 GET + 10 POST）**：只读 GET `/deals-butler/snapshot`、按 `evidenceId` 读原文的 `/deals-butler/evidence` 与连接器运行态 `/deals-butler/connector-runtime`；以及仅老板在控制台显式点击触发的同源防 CSRF POST 路由 `/deals-butler/archetype-override{,/reset}` 与 8 条连接器托管路由 `/deals-butler/connector-{probe,servers,policy,mapping,commit,sync,session-scope,undo}`（AI 工具不可调用）。

## 包内结构

`src/` 是仓库中的 TypeScript 源码；`pnpm build` 用 `tsconfig.build.json` 编译到 gitignored 的 `lib/`，包清单的 `main`/`exports` 指向 `lib/`，发布暂存也带 `lib/`。运行时零外部 npm 依赖。

```text
cordis.patch.yml          Host 共享行
presets/deals.patch.yml   agent preset 行
presets/deals/skills/     角色独占 skills
archetypes/               6+1 类显性商业形态蓝图（MAP/schema/样例/多角色工作流）
tsconfig.build.json       TypeScript 构建配置（src → lib）
lib/                      编译产物（gitignored；DSH 加载）
src/host/                 Host 路由、同源入口、`dealsArchetypes` 与托管连接器（`connector-{runtime,routes}.ts`）
src/client/               眼前生意盘、会话工作台、管家设置（3 Tab）与连接器向导/防火墙
src/tools/                8 个工具适配、render、工作流运行器与连接器四层活体防线
src/engine/               零依赖确定性引擎（纯 BigInt / 整数分 / 基点 / `connectors/` 混合账本）
```

## 用之前要准备什么

1. 有一个装着 `生意管家/` 的工作区或目录。会话工具与首页都读 `DEALS_DATA_DIR`（会话工具优先级：显式 `dataDir` → preset `deals-tools` 行 `config.dataDir` → `DEALS_DATA_DIR` → 会话工作区 `生意管家/`）；首页还接受 Host `deals-butler` 行的 `dataDir`。独立 harness 的 `start` 会在未设置 `DEALS_DATA_DIR` 时指向仓库演示目录并设置 `DEALS_DEMO=1`；其他启动方式请显式设置。演示标记只由 Host `config.demo` 或 `DEALS_DEMO` 提供，不按路径猜。
2. 按数据合同放好 CSV 或同名 `.xlsx`/JSON 文件：`销售/`、`报价/`、`快照/`、`原始资料/` 与可选的 `规则.json`。L1 会议纪要/邮件导出放在 `原始资料/L1/`（`.md`/`.txt`，可选 frontmatter），由引擎只读派生信号/互动。完整表头、xlsx 支持矩阵与 L1 格式见仓库的 `docs/design/DATA-CONTRACT.md`。
3. 选「生意管家」agent preset 的新会话使用。工具只在该 preset 内注册，普通 coding/chat 会话看不到它们。

安装或升级后请**重启 `dsh` 进程**并执行浏览器硬刷新（`Cmd/Ctrl + Shift + R`）。演示数据在仓库 `deals-workspace/生意管家/`；终端可用 `node tools/deals/demo.ts --asOf 2026-12-17` 先看结果。

## 边界

- 只读、只判断：不写 CRM/财务/邮箱，不发邮件，不生成对外报价/投标文件；`schedule` 工具只在用户明确要求时创建或修改定时任务。
- 通用 `read`/`glob`/`grep` 由 preset 的 `deals-tools` 守卫限制在当前会话工作区内；写工具与未授权外部 MCP 动作被双层默认拒绝防线拦截。`deals_*` 的 `dataDir` 另有工作区校验。
- AI/LLM 工具的唯一写动作是 `deals_snapshot` 写入数据目录下的 `快照/YYYY-MM-DD.json`；另仅老板在「管家设置」显式点击触发的 owner-only 同源防 CSRF Host POST 可原子写 `定制叠加/`（单型规程与连接器托管配置）、`readonly-guard-policy.json`、`数据源映射.json` 及受控只读镜像 `缓存/{L0,L1}/` 并保留 `.history/` 一键回退。
- 数字由 `src/engine/` 里的确定性代码用整数分/基点计算；模型不得心算。
- 原始风险证据必须能在 `来源文件` 中校验到原文摘录；校验不过只能标「待核实」。
- 当前数据入口覆盖本地 CSV、同名 `.xlsx`（受限支持矩阵）、JSON、Markdown、`原始资料/L1/` 本地导出，以及通过 Streamable-HTTP 只读 MCP 同步的 `缓存/{L0,L1}/`（支持纯云端 0 本地 CSV 与混合共存；内置模拟企业 MCP 体验命令 `pnpm mcp:sim` 与演练手册 [MCP-SIMULATOR-PLAYBOOK.md](../../docs/operations/MCP-SIMULATOR-PLAYBOOK.md)）；真实企业邮箱/飞书/OAuth 连接器试点（Phase B2）仍在 backlog。
- 英文模式下界面固定文案已双语化，后端引擎生成的部分结论理由仍为中文；视觉/可用性仍需人工按 [浏览器检查单](../../docs/verification/VERIFICATION.md#首页浏览器检查单) 观察。

## 自检

仓库根目录：

```sh
pnpm install
pnpm typecheck
pnpm build
pnpm test
pnpm verify
```

`pnpm test` 先编译插件/探针，再覆盖引擎、工具、Host、客户端与仓库门禁测试；`pnpm verify` 检查布局、bundle/preset、skills、locale、图标、链接、Agent Notes、backlog 与代码不变量。真实 harness 挂载由 `pnpm probe:harness` 验证，页面渲染与交互由 `pnpm probe:page` 验证，模拟企业 MCP 与混合/纯云端连接器端到端路径由独立 opt-in 探针 `pnpm probe:connector` 验证。
