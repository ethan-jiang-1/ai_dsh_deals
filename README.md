<div align="center">

  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/hero-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="assets/hero-light.svg">
    <img src="assets/hero-light.svg" alt="Minke 生意管家 · Minke" width="100%">
  </picture>

  <p><strong>给老板本人用的只读生意参谋——把散落表格与纪要算成眼前几单生意，纯 BigInt 零心算、逐条溯源原文、零代码定制审单规程（Overlay, not a fork）。</strong></p>

  <p>
    <a href="packages/dsh-deals-butler/package.json"><img src="https://img.shields.io/badge/DSH-%5E0.3.0--rc.4-2563eb?style=flat-square" alt="DSH Compatibility"></a>
    <a href="packages/dsh-deals-butler/package.json"><img src="https://img.shields.io/badge/version-0.1.0-0f766e?style=flat-square" alt="Version 0.1.0"></a>
    <a href=".github/workflows/verify.yml"><img src="https://img.shields.io/badge/CI-GitHub%20Actions-334155?style=flat-square&logo=github" alt="CI Workflow"></a>
    <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-d97706?style=flat-square" alt="License: MIT"></a>
  </p>

  <p>
    <a href="#界面预览"><b>界面预览</b></a> ·
    <a href="#为什么是它"><b>为什么是它</b></a> ·
    <a href="#怎么工作"><b>怎么工作</b></a> ·
    <a href="#核心体验亮点"><b>核心亮点</b></a> ·
    <a href="#快速开始与上手"><b>快速开始</b></a> ·
    <a href="#30-秒声明式定制与伴生扩展"><b>声明式定制</b></a> ·
    <a href="#安全隐私与已知边界"><b>安全与边界</b></a> ·
    <a href="#源码开发与文档地图"><b>源码开发</b></a>
  </p>

</div>

> **社区独立项目声明**：`@local/dsh-deals-butler`（产品名：**Minke 生意管家 / Minke**）基于 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 以标准 DSH Bundle Overlay 形式构建，不 fork 上游内核；本项目由社区独立维护，与 DeepSeek 官方无从属或背书关系。

---

## 界面预览

主界面在亮色与暗色主题下自适应切换，保留原生桌面侧栏体验，一打开就是**「眼前生意盘」**（探索 / 在谈待拍板 / 正在做等回款 / 过去已结），以下截图全部采自仓库内 100% 合成演示工作区 `deals-workspace/生意管家/`：

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/preview-board-dark.png">
    <source media="(prefers-color-scheme: light)" srcset="assets/preview-board-light.png">
    <img src="assets/preview-board-light.png" alt="生意管家眼前生意盘主界面预览（随 GitHub 明暗主题自动切换）" width="100%">
  </picture>
</p>

| 核心工作面 | 实拍截图 |
|---|---|
| **单子简明账 + 原地原文溯源**<br>点击任一商机展开单层简明账抽屉，点「证据」原地切入二级原文视图并高亮关键摘录与出处（零双层叠抽屉）；按 `Escape` 逐层返回并归还焦点。 | ![单子简明账与原地原文溯源](assets/preview-brief-original.png) |
| **正式报价防自欺沙盒**<br>将质保、垫资资金成本与税费一并计入真实毛利，动态渲染底线标尺与达线条件；非法输入实时标脏拦截，不让模型心算也不放过拍脑袋低价。 | ![正式报价防自欺沙盒与底线标尺](assets/preview-quote-sandbox.png) |
| **左栏四级分频工作面与多角色流水线**<br>左栏按使用频次直达「资料账本」「生意规矩」「接入与高级」，零横向 Tab 拥挤；集中管理本机/云端只读来源、6+1 类生意原型百分数阈值与多角色联审步骤；仅老板本人可同源防 CSRF 保存并一键撤销。 | ![资料账本、生意规矩与多角色流水线](assets/preview-audit-studio.png) |

---

## 为什么是它？

| 维度 | 通用云端 AI 聊天 | 传统 BI / CRM 看板 | 默认编程向 DSH | **生意管家（本项目）** |
|---|---|---|---|---|
| **录入负担** | 靠人工反复粘贴长上下文 | 强依赖销售持续填表维护 | 面向代码仓库工作流 | **零录入：直读现有 Excel/CSV/纪要，零表也能先聊一单** |
| **算账可信度** | 依赖大模型心算，易漂移出错 | 有汇总但缺报价底线推演 | 靠开发者自己写脚本验算 | **纯 BigInt / 整数分代码算清真实毛利、利润拆解桥与三条达线路径** |
| **证据与核验** | 容易把推断说成事实 | 只有状态字段，难回原话 | 无业务原文校验契约 | **每条风险必须字面匹配原文，校验不过诚实降级为「待核实」** |
| **写回与安全** | 数据发往第三方对话上下文 | 权限复杂，误改成本高 | 默认带终端/写文件工具 | **只读红线 + 双层默认拒绝防火墙，不写回 CRM/财务/邮箱** |
| **多单型与审单** | 靠粘贴长提示词凑合 | 刚性字段难适配混合大单 | 通用单代理编程模式 | **6+1 类封闭商业形态 + 局部性优先多角色联审会签** |
| **数据主权与定制** | 黑盒托管，难审计 | 定制需开发排期与费用 | 改插件源码门槛高 | **纯本地文件 + 3 层零代码定制（叠加覆盖 / 伴生模板）** |

---

## 怎么工作？

从老板现有的文件夹到拍板底牌，所有关键数字和原文校验都在本地确定性引擎内完成：

```mermaid
flowchart LR
  Files["现有文件夹 / Excel / CSV / L1 纪要"] --> Engine["确定性 BigInt 引擎 & 原文校验"]
  Engine --> Desk["眼前生意盘（四态大局 & 钱袋水位）"]
  Desk --> Brief["单子简明账 / 原地原文视图"]
  Brief --> Sandbox["报价沙盒 / 决策研判利润拆解桥"]
  Brief --> Audit["6+1 原型多角色联审会签"]
  Audit --> Boss["老板拍板（对外动作由人完成）"]
```

内置 **6+1 类显性商业形态蓝图**（清单正本见 [`archetypes/MAP.md`](packages/dsh-deals-butler/archetypes/MAP.md)），每条流水线采用局部性优先（`self-contained`）目录结构，拷贝局部零跨业务爆炸半径：

| 编号 | 目录 | 生意类型 | 核心指标 | 默认多角色核查工作流 |
|---|---|---|---|---|
| `01` | `01-fixed-delivery/` | 定制交付 / 工程项目 | 真实毛利率 | `wf-fixed-delivery-sow-audit` |
| `02` | `02-trade-epc/` | 设备分销 / 背靠背贸易 | 真实净利率 | `wf-trade-compliance-cashflow-audit` |
| `03` | `03-recurring-saas/` | 订阅 / 续费 / 托管运维 | 静态回本周期 | `wf-saas-retention-sla-audit` |
| `04` | `04-time-material/` | 按人月 / 驻场服务（T&M） | 综合净毛利率 | `wf-tm-utilization-rate-audit` |
| `05` | `05-milestone-mfg/` | 定制生产 / OEM 里程碑 | 综合毛利率 | `wf-mfg-moq-tooling-audit` |
| `06A` | `06a-composite/` | 混合拆包大单 | 实锁保证毛利率 | `wf-composite-parallel-audit` |
| `06B` | `06b-general-fallback/` | 通用收支兜底守门 | 已知上限毛利率 | `wf-general-clarify-gate` |

---

## 核心体验亮点

- **眼前生意盘与渐进深潜（零表也能起手）**：不再用僵硬的周报门禁拦住老板。首屏 10 秒看清今日先盯 3 件事、钱袋子逾期与未排期水位、跨季回款时间线与四态生意盘（清单/四列看板一键切换）；即使目录里一张表都没有，也能在 Day 0 冷启动态直接丢进一段话开聊眼前这一单。
- **纯代码算账与利润拆解桥**：把质保、垫资资金成本与税负一并纳入真实毛利（纯 BigInt 整数分 / 基点运算，杜绝浮点误差与模型心算）；会话顶部「决策研判」给出严守会计守恒的利润拆解桥与三条达线谈判路径，并自动收起右栏防重影。
- **每条风险都能点回原文**：文档摘录、表格行与快照条目都走独立只读 `/deals-butler/evidence` 接口原地高亮展示；找不到出处或原文校验失败，一律诚实标示「待核实」，绝不编造「已发现」风险。
- **前台纯净跑单，后台按频次分屏管理**：日常审单界面零配置滑块噪音；左栏按频次直达「资料账本」「生意规矩」「接入与高级」三个独立工作面，不再把高频账本与低频 IT 调试挤进一层横向 Tab。规程与连接保存仅限老板在控制台显式点击同源防 CSRF 路由，AI 工具完全无权调用，且可一键撤回或恢复出厂默认。

---

## 快速开始与上手

### 前置要求

| 依赖 | 版本要求 |
|---|---|
| DeepSeek Harness（`dsh`） | `^0.3.0-rc.4`（单源声明于 [`current-dsh.json`](docs/verification/current-dsh.json) 与包清单 `engines.dsh`） |
| Node.js | `^24.22.3 \|\| >=26.13.1` |
| pnpm | `11.28.5` |

> **分发口径说明**：本项目已按 [MIT License](LICENSE) 开源，当前以源代码与本地构建暂存包（`@local/dsh-deals-butler`）形态分发，**尚未发布至公共 npm registry**；运行时零外部 npm 依赖。

### 方式 A：仓库独立隔离 harness（推荐体验路径）

```sh
# 0. 若尚未安装 DSH（当前验证版本 0.3.0-rc.4）
npm install --global @deepseek-ai/dsh@0.3.0-rc.4

pnpm install

# 1. 建立本地隔离 DSH_HOME（runtime/harness-home/）与专用 profile 并安装本包
pnpm harness setup

# 2. 启动并打印 URL（默认端口 3087，不自动打开浏览器、不碰全局 ~/.dsh）
pnpm start
```

- `pnpm start` 默认使用端口 `3087`；可用 `DEALS_RUN_PORT=<port>` 或 `--port <port>` 覆盖，`--port 0` 交给系统分配空闲端口。3087 被占用时换端口。
- 未设置 `DEALS_DATA_DIR` 时默认读取仓库合成演示目录 `deals-workspace/生意管家/`；查看真实本地目录可传 `DEALS_DATA_DIR=/absolute/path/to/公司/生意管家`。
- 默认隔离 `runtime/harness-home/` 启动时优先**只读**复用 `~/.dsh` 中的 DSH 内置 DeepSeek provider（`deepseek-official` / `deepseek-account` 最小凭据引用；无凭据时再回退 `~/.dsh` 默认模型，零写入 `~/.dsh`；传 `--no-inherit-model` 可关闭，自定义 `--home` 仍默认不读 `~/.dsh`）。

### 方式 B：导出预构建 TGZ 装进专用 profile

```sh
pnpm build:dist   # 产出 _dist/dsh-deals-butler-0.1.0.tgz、目录包与 SHA256SUMS
dsh plugin --profile my-deals add "file:/absolute/path/to/_dist/dsh-deals-butler-0.1.0.tgz"
dsh --profile my-deals --no-open --port 0
```

> **防坑提醒**：请勿装进全局或共享 `web` profile。更新本包后请先**重启 `dsh` 进程**并在浏览器执行硬刷新（`Cmd/Ctrl + Shift + R`），避免旧缓存导致界面未刷新。

### 方式 C：零浏览器 10 秒终端试跑

```sh
node tools/deals/demo.ts --asOf 2026-12-17
```

直接用合成演示数据打印资金水位、风险商机、真实毛利与必须谈的条款。

### 方式 D：内置模拟企业 MCP 混合 / 纯云端全链路体验（无外部账号）

```sh
# 终端 1：启动标准 MCP 2025-03-26 模拟企业服务（支持 cn-erp 与 en-saas 2 页分页 + 6 写陷阱 + 6 对抗模式）
pnpm mcp:sim

# 终端 2：启动独立隔离 harness，进入「接入与高级 → 只读接入向导」试探并一键生效同步
pnpm harness setup && pnpm start
```

完整手工剧本（Hybrid 混合对比、Pure-Cloud 0 本地 CSV 接入、Rug-Pull 实时熔断、明文密钥拦截与一键撤销）见 **[模拟企业 MCP 演练手册](docs/operations/MCP-SIMULATOR-PLAYBOOK.md)**。

### 首次打开，试试这 4 件事

1. **10 秒扫盘**：在「眼前生意盘」展开跨季回款时间线、切换清单/四列看板，点开 `OPP-1101` 抽屉查看简明账并点击「证据」回看沟通纪要原文。
2. **试算报价底线**：在单子抽屉里打开正式报价沙盒，调整人天或质保期限，观察底线标尺与必须谈的条款如何即时变化。
3. **体验模拟企业 MCP 混合账本**：按 [MCP-SIMULATOR-PLAYBOOK.md](docs/operations/MCP-SIMULATOR-PLAYBOOK.md) 跑 `pnpm mcp:sim`，在「接入与高级」试探并同步云端商机，对比 `OPP-1101` 本地/云端差额、查看远端原文头，再一键整包撤销。
4. **会话追问与核查**：新建会话时 Workspace 选 `deals-workspace/`、preset 选「生意管家」，直接问：「跑本周三问」或「帮我核一下江北机场这笔报价能不能接」。

---

## 30 秒声明式定制与伴生扩展

公司专属口径与审单流程按 **3 层优先级**解耦，无需改核心源码：

1. **Layer 0（随包标准库）**：[`packages/dsh-deals-butler/`](packages/dsh-deals-butler/README.md) 内的 `archetypes/` 标准蓝图；
2. **Layer 1（公司纯数据热覆盖）**：在 `<dataDir>/定制叠加/archetypes/<slug>/` 放纯 JSON 覆盖文件（例如调高 `01-fixed-delivery` 毛利底线），亦可直接在「生意规矩」可视化保存与回退：

```json
{
  "schemaVersion": "1.0.0",
  "archetypeId": "fixed-delivery",
  "thresholds": {
    "floorMarginBps": 1500,
    "targetMarginBps": 2200
  }
}
```

3. **Layer 2（零依赖伴生 Bundle 扩展）**：通过仓库随附的 [`packages/dsh-deals-companion-template/`](packages/dsh-deals-companion-template/README.md) 接入 Host `ctx.dealsArchetypes` 注册企业专属流程或经守恒校验的自定义算子，**零修改 `preset-deals`**。

```sh
pnpm wf:check                  # 校验全部 v2 多角色流水线（局部性 / invariant / policy 门禁）
pnpm wf:explain <wf-id>        # 一屏打印可改文件、波次拓扑、工具范围与复跑命令
pnpm wf:dry-run <wf-id>        # 零模型预演波次裁剪与入口 Gate
```

---

## 安全、隐私与已知边界

- **只读红线与双层防火墙**：不写回 CRM/财务/邮箱、不外发、不挂载通用写文件/Shell 工具；通用 `read`/`glob`/`grep` 被限制在当前会话工作区内，未授权 MCP 工具、写动作与未证明只读语义的工具名由 `ctx.tools.restrict` + `ctx.tools.guard` 双层默认拒绝防线拦截；工作区 `AGENTS.md`/`CLAUDE.md` 仅作证据、绝不作角色指令。
- **仅有的受控本地写**：AI/LLM 工具唯一写动作是 `deals_snapshot` → `<dataDir>/快照/YYYY-MM-DD.json`；另仅由老板在控制台显式点击触发 owner-only 同源防 CSRF POST 原子写 `<dataDir>/定制叠加/`（单型规程与连接器托管配置）、`readonly-guard-policy.json`、`数据源映射.json` 及受控只读镜像 `缓存/{L0,L1}/` 并保留 `.history/` 可一键回退（外部系统、本地原始事实表与 AI 工具保持 100% 只读）。
- **隔离运行与数据主权**：`tools/harness/harness.ts` 默认使用仓库内 `runtime/harness-home/`，不碰全局 `~/.dsh`；卸载插件不删除你的本地业务文件夹。
- **诚实已知边界**：
  - `.xlsx` 为受限直读支持矩阵（只读缓存值、不支持合并单元格/隐藏行列/公式求值），详见 [DATA-CONTRACT.md](docs/design/DATA-CONTRACT.md)；
  - 本地 L1 支持 `原始资料/L1/` 只读导出，远端只读 MCP 同步与混合/纯云端账本已通过内置模拟企业 MCP（`pnpm mcp:sim` + `pnpm probe:connector`，见 [演练手册](docs/operations/MCP-SIMULATOR-PLAYBOOK.md)）端到端实证；真实企业邮箱/飞书/OAuth 连接器试点（Phase B2）仍在 backlog 等待按户授权；
  - 本交付不自动创建 `schedule` 定时任务，也不自动记录点击/采纳率；
  - 英文模式下界面固定文案已双语化，后端引擎生成的部分结论理由仍为中文；
  - 不承诺预测准确率；在线双厂商实时模型 `behavior-eval` 与真人最终视觉/可用性走查仍如实标注为未验证（详见 [VERIFICATION.md](docs/verification/VERIFICATION.md)）。

---

## 源码开发与文档地图

<details>
<summary><b>从源码开发、目录结构与门禁命令（维护者 / 贡献者展开）</b></summary>

手写源码/测试/工具/探针只收 TypeScript（`.ts`/`.d.ts`）；DSH 加载的 `lib/` 为构建产物（gitignored）。

```sh
pnpm typecheck               # 全部 TS 源的类型检查
pnpm build                   # 编译主插件、伴生模板与探针到 lib/
pnpm test                    # build + 运行全部引擎/工具/Host/客户端/门禁测试
pnpm verify                  # 布局、bundle/preset、skills、链接、Notes、backlog、代码不变量门禁
pnpm check                   # typecheck + test + verify + gate-negative + test:teeth
pnpm check:full              # 同 CI 的完整链；成功时由 check-full.ts 写 schema-3 机器回执，失败不改 current-verification.json
pnpm mcp:sim                 # 启动标准 MCP 2025-03-26 模拟企业服务（手工演练见 docs/operations/MCP-SIMULATOR-PLAYBOOK.md）
pnpm probe:connector         # 零作弊真浏览器连接器 E2E（7 路：Hybrid / Pure-Cloud / OAuth / CLI / Coexistence / Enterprise OIDC / OAuth Fault）
pnpm probe:page              # 隔离 harness + headless Chrome 页面渲染与交互探针
pnpm probe:page --url '<URL>' # 对已启动的实际 URL 验证首屏（日志脱敏）
pnpm probe:harness           # 临时 DSH_HOME 安装/挂载/preset/skill 发现探针
pnpm probe:dist              # 打包 TGZ 并在干净临时 profile 中验证
pnpm bug:new ...             # 新建缺陷卡（自动取号、更新索引）
```

| 路径 | 作用 |
|---|---|
| `assets/` | 对外品牌横幅（明暗双态 SVG）与合成演示实拍图（`< 1 MiB`） |
| [`packages/dsh-deals-butler/`](packages/dsh-deals-butler/README.md) | 主插件包（Host / Client / 8 工具 / 确定性引擎 / 6+1 原型蓝图 / skills） |
| [`packages/dsh-deals-companion-template/`](packages/dsh-deals-companion-template/README.md) | Layer 2 零依赖伴生 Bundle 模板 |
| `deals-workspace/` | 100% 合成演示工作区（含 `生意管家/`） |
| `docs/` | 产品、设计/合同、运营与验证文档 |
| `notes/` | DSH 原生 Agent Notes（持久决定与被否决方案） |
| `_backlog/` | 推敲、问题、缺陷、研究题与触发条件 |
| `checks/` · `tests/` · `probes/` · `tools/` | 门禁检查 / 回归测试 / 运行态探针 / harness 与构建工具 |
| `runtime/` | 本地隔离运行残留（gitignored，仅保留 `README.md`） |

</details>

- 维护者常驻指令与授权矩阵：[AGENTS.md](AGENTS.md) · 开发宪章：[CHARTER.md](CHARTER.md) · 术语表：[GLOSSARY.md](docs/GLOSSARY.md)
- 产品与架构：[docs/README.md](docs/README.md) · [PRODUCT.md](docs/product/PRODUCT.md) · [ROADMAP.md](docs/product/ROADMAP.md) · [ARCHITECTURE.md](docs/design/ARCHITECTURE.md)
- 合同与证据：[DATA-CONTRACT.md](docs/design/DATA-CONTRACT.md) · [EVIDENCE.md](docs/design/EVIDENCE.md) · [OPERATIONS.md](docs/operations/OPERATIONS.md) · [MCP-SIMULATOR-PLAYBOOK.md](docs/operations/MCP-SIMULATOR-PLAYBOOK.md) · [VERIFICATION.md](docs/verification/VERIFICATION.md)
- 长期决定与负知识：[notes/README.md](notes/README.md)
- 随包文档与伴生模板：[packages/dsh-deals-butler/README.md](packages/dsh-deals-butler/README.md) · [packages/dsh-deals-companion-template/README.md](packages/dsh-deals-companion-template/README.md)

---

## 致谢与许可证

基于 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 构建。本项目按 [MIT License](LICENSE) 开源（严禁向仓库提交任何真实经营数据、凭据或个人隐私）。
