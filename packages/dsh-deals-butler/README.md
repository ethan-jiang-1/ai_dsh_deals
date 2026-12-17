# 生意管家 · DSH bundle

把老板文件夹里的商机表、合同、回款、互动态、信号和报价单，算成三个入口问题：**钱够不够、哪单要出事、这笔报价能不能接**。每条判断带出处与置信度；只读，不写回业务系统。

> 本包应装进它自己的 harness/profile，不应注册到全局 DSH 或现有 `web` profile。仓库根提供 `node tools/harness.mjs setup` / `start`：它会建立隔离的 `DSH_HOME` 与专用 profile，再安装本包。

## 装好后有什么

- **侧栏「生意管家」**：三问首页。它读取 Host 端 `/deals-butler/snapshot` 的只读结果，展示目标/已签/高置信在途/缺口、风险商机、报价真实毛利与必须谈的条款。
- **agent preset「生意管家」**（新建会话时选择）：只读 fs、skill 加载、schedule、ask-user，以及 `deals_*` 工具。
- **工具**：`deals_scan`（数据可用性）、`deals_overview`（M1）、`deals_health`（M2）、`deals_quote`（M5）、`deals_snapshot`（记录本地周快照）。
- **skills**：周检、风险分诊、报价谈判、数据契约。技能正文按需加载；名称与截断描述会在首个请求前作为持久 catalog 消息出现，因此要控制数量和描述长度。
- 一个 owner-only、只读、不接受路径参数的 Host 路由。

## 包内结构

```text
cordis.patch.yml          Host 共享行
presets/deals.patch.yml   agent preset 行
presets/deals/skills/     角色独占 skills
src/host/index.js         Host 路由
src/client/index.js       三问首页
src/tools/                工具适配与渲染
src/engine/               确定性引擎
content/                  随包只读知识（当前无消费者，仅 README）
```

## 用之前要准备什么

1. 有一个装着 `生意管家/` 的工作区或目录。会话工具默认读当前会话工作区的 `生意管家/`，也会读 preset `deals-tools` 行的 `config.dataDir`；首页读 Host `deals-butler` 行的 `dataDir` 或 `DEALS_DATA_DIR`。独立 harness 的 `start` 会在未设置时指向仓库演示目录；其他启动方式请显式设置，否则不保证能找到演示目录。
2. 按 L0 数据合同放好 CSV/JSON 文件：`销售/`、`报价/`、`快照/`、`原始资料/` 与可选的 `规则.json`。完整表头与计算口径在仓库的 `docs/design/DATA-CONTRACT.md`。
3. 选「生意管家」agent preset 的新会话使用。工具只在该 preset 内注册，普通 coding/chat 会话看不到它们。

演示数据可以在仓库的 `deals-workspace/生意管家/` 找到；终端可用 `node tools/demo.mjs --asOf 2026-12-17` 先看结果。

## 边界

- V0.1 只读、只判断：不写 CRM/财务/邮箱，不发邮件，不生成对外报价/投标文件；schedule 工具只在用户明确要求时创建或修改定时任务。
- 只读不等于读范围受限：通用 `read`/`glob`/`grep` 可触达 Host 可达文件；只有 `deals_*` 的 `dataDir` 受会话工作区约束，skill 发现隔离也不等于读隔离。
- 唯一写动作是 `deals_snapshot` 写入数据目录下的 `快照/YYYY-MM-DD.json`。
- 数字由 `src/engine/` 里的代码用整数分/基点计算；模型只调用与解释。
- 原始风险证据必须能在 `来源文件` 中校验到原文摘录；校验不过就只能标「待核实」。
- 当前数据入口是 CSV/JSON/Markdown；`.xlsx` 直读、邮箱/飞书接入、工作区绑定和证据点开原文是后续 backlog。
- 面板会展示证据摘录与出处，但还没有从面板直接打开原文件的动作；`pnpm probe:page` 可在隔离 harness 下确认页面能渲染，视觉/可用性仍需人工按 [浏览器检查单](../../docs/verification/VERIFICATION.md#首页浏览器检查单) 观察。

## 自检

仓库根目录：

```sh
pnpm install
pnpm test
pnpm verify
```

`pnpm test` 覆盖仓库 `tests/` 下的 CSV、金额/比例、M1/M2/M5、原文校验降级、周快照、工具参数边界与客户端视图/组件渲染；`pnpm verify` 检查目录布局、bundle/preset、skills 源目录、locale、图标、client 边界、链接、Agent Notes 与 backlog。真实 harness 的 preset 与 skill 发现由根目录 `pnpm probe:harness` 验证。
