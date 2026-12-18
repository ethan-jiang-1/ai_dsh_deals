---
topic: requirements-v01-review
intent: 原始需求里的底层技术承诺在 DSH 0.3.0-rc.2 的真实支持情况与第一阶段取舍依据
---

# 原始需求的技术承诺与 DSH 0.3.0-rc.2 实际支持

> 2026-12-18 更新：06 已按 owner 决定落地——专用「生意管家」会话内 `this_session`，周一/周三 08:30、周五 16:30（Asia/Shanghai），创建流程与 prompt 已写入 `deals-weekly` skill/OPERATIONS；隔离 schedule 探针验证了 Host schedule service（创建三条、核对下次本地时间、删除），没有替老板创建真实任务。真实用户请求后的创建与首两轮投递仍未验证。本文以下为阶段一启动时的技术调研快照。

> 只读调研：未改 profile、未安装包、未启动服务、未改本仓除本文外的文件。
> 证据基线：`DSH` = `/Users/bowhead/.nvm/versions/node/v24.23.0/lib/node_modules/@deepseek-ai/dsh/`；`REPO` = `/Users/bowhead/ai_dsh_deals/`。运行版本由 `cordis_inspect` 的 Host `Runtime.getVersion` 返回 `0.3.0-rc.2`；Host `Config.listConfigs(name: "@deepseek-ai/dsh-llm-pi-ai")` 确认该适配器在当前 profile 挂载。下文 `DSH/...:行` 均指安装目录内的文件；`REPO/...:行` 指本仓文件。

## 结论摘要

| 技术点 | 原始期望 | DSH 0.3.0-rc.2 实际 | 对本仓的含义/阶段建议 |
|---|---|---|---|
| 模型可换 | model adapter 插件，换国产模型不改代码 | 模型是 Cordis 插件，但第三方模型通常只需 provider 配置；`dsh-llm-pi-ai` 已覆盖 OpenAI-compatible 网关与内置 catalog（含 DeepSeek、Kimi/Moonshot、MiniMax、Qwen token plan、GLM/Z.AI、Xiaomi 等），自定义 adapter 只在协议不被支持时需要 | V0.1 不做 adapter 插件；把「换模型」写进部署手册：Models 页或 profile/home patch 配 provider、key、baseURL、协议；用目标国产模型真跑一次工具调用验证。只有协议不兼容才写新 adapter |
| 私有化部署 | sandbox 插件 + 本地存储 | 单 owner 本机 Web Host：`$DSH_HOME` + profile + loopback/反向代理 + launch token；sandbox 是 Host 级文件写策略（bwrap/Landlock/Seatbelt/ACL），不隔离读与网络；无内置多租户 | 本仓独立 harness 适配「单老板、本机/内网单机」试点；不要承诺多用户、网络隔离、读隔离。政企内网需主机/网络/容器层加固，并关闭遥测与会话上传 |
| 定时主动开口 | scheduling 插件，周一晨报/截止前提醒 | Host `dsh-schedule` + preset 内 `schedule_*` 工具；可投递到当前会话、首次创建后复用的会话、每次新会话；preset 只能暴露工具，不能预置任务；Host 不在时不投递 | 三条周报可在专用「生意管家」会话里用 `this_session` 创建，但必须用户明确授权、手动选择时间和会话；`new_once` 是每条任务各建一个会话，不等于「固定一个会话」；保留人工创建与首两轮验证 |
| 一个标一条流水线 | 子 Agent 并行技术/商务/资质 | 有 `subagent`/`subagent_fork`、耐久子会话、完成通知、`maxActiveSubagents=8`、默认 `maxDepth=1`；另有 Agent Teams 共享任务板（默认关闭，最多 256 任务，共享工作区、不建隔离目录） | DSH 提供并行与任务板原语，但不提供确定性流水线；V0.1 不启用。M3/M4 若要做得先定义子 preset、结果合同、权限与验收；普通子 Agent 不等于「一个标一条流水线」 |
| 算账必须精确 | Code mode，模型写代码算毛利/人天/敏感性 | 实际特性是 PTC：`run_code`（TypeScript）替代直接工具调用；有文件沙箱、审批、超时与调用上限；程序与嵌套工具调用会记录，但中间值不可从回放重建，程序不自动重跑 | 本仓 Agent Note 的否决理由基本成立；但「Code mode」不是 DSH 术语，且 PTC 不是精度保证。V0.1 继续用确定性引擎；将来临时分析可加「命名 PTC program 工具」调用既有 `deals_*`，不要把基础三问切到 `run_code` 根 |
| 行业知识固化 | skills | `skill-filesystem` + `tool-skill`，目录发现、正文按需加载；本仓已使用 preset 内 skills，且发现隔离不等于读隔离 | 已满足；继续把行业口径放 skills、规则放引擎；控制技能数量与描述长度，因为 catalog 在首个请求前进入上下文 |
| 审计底稿 | 仅追加会话日志，全量可回放 | 逻辑上 append-only；模型可见即落盘（system/user/assistant/tool、request header/tools、失败 attempt、压缩替换）；但 Host 路由/面板计算不在会话内，Trajectory 的原始工具值只在内存，`思维链` 取决于 provider 是否流式返回；未发现内置防篡改/签名 | 本仓 `ARCHITECTURE.md` 的表述比原始需求准确；应把「全量可回放」限定为「会话内模型上下文可重建」，首页 `/deals-butler/snapshot` 的计算若要审计需另加产品级记录；不要承诺 CoT 或确定性重跑 |
| 数据接入/零录入 | L0 Excel，L1 邮箱/飞书 | 附件保存原文件但无 xlsx/PDF 解析；Office skill 可渲染/转换/重算，但需挂工具、部分操作要 shell、渲染要图像模型，LibreOffice 在 Host 进程内不受沙箱约束；官方连接器含飞书/企微/钉钉/腾讯会议等但默认未安装，无邮件连接器；MCP 可接外部服务器，server instructions 会进入 system prompt | L0 仍应做确定性 xlsx 适配器；DSH 的 Office 工具是模型驱动路径，不提供单元格级证据。L1 先做只读探针：飞书官方连接器是候选，邮件需 MCP/自建；授权、证据坐标、保留期、prompt-injection 边界都还没解决 |
| 生成（M4） | 后续版本 | 有 `present`、Office 工具、Python/Office skill、fs/shell；但 V0.1 preset 未挂这些，且转换文件需 shell 复制、原生 Office 引擎不在沙箱内 | 留到 M4；届时新增专用工具/preset 与审批边界，不要直接在老板 preset 打开 shell/写工具 |

## 取证面与术语

- 已读 DSH 文档：`docs/user/guide/{providers,schedule,public-deployments}.md`；`docs/subsystems/{sandbox,session,persistence,ptc-runtime,web-server}.md`；`docs/architecture.md`；`docs/cookbook/adding-an-llm-adapter.md`；`docs/config-catalog.md` 与 `docs/tool-catalog.md` 按需检索。
- 已读 DSH 包 README/源码目录：`dsh-llm-pi-ai`、`dsh-llm`、`dsh-agent-preset`、`dsh-agent-default-model`、`dsh-home-paths`、`dsh-host-authentication-token`、`dsh-client-connection`、`dsh-api-remote-access`、`dsh-experimental-liveshare`、`dsh-sandbox-local`、`dsh-fs-sandbox`、`dsh-schedule`、`dsh-tool-schedule`、`dsh-subagent`、`dsh-tool-subagent`、`dsh-agent-team`、`dsh-tool-agent-team`、`dsh-tool-registry-ptc`、`dsh-ptc-runtime-node`、`dsh-workflow-ptc`、`dsh-tool-workflow`、`dsh-client-ui-trajectory`、`dsh-session-log-export`、`dsh-session-log-deepseek`、`dsh-session-persistence-jsonl`、`dsh-attachment`、`dsh-attachment-local`、`dsh-tool-document`、`dsh-skill-office`、`dsh-official-bundles`、`dsh-mcp-client`、`dsh-credentials-local`、`dsh-session-telemetry-otel`、`dsh-client-product-analytics`、`dsh-base`、`dsh-web-app`。
- Live：`cordis_inspect` Host `Runtime.getVersion` 与 `Config.listConfigs(name: "@deepseek-ai/dsh-llm-pi-ai")`；`node_modules/@deepseek-ai/` 下连接器包存在性检查。未创建 schedule、未装连接器、未调用真实模型、未做目标 OS 的 sandbox/浏览器验证。
- 本仓：`docs/{PRODUCT,ARCHITECTURE,OPERATIONS,ROADMAP}.md`；`_backlog/_archived/research/requirements-v01-review/2026-12-17-original-requirements.md`；`_backlog/_archived/settled_issues/2026-12-17-06-weekly-rhythm.md`；`notes/implemented/architecture/2026-12-17-numbers-run-in-code.md`；`tools/harness.ts`。当前 V0.1 只落地 M1/M2/M5 的确定性引擎与框架，M3/M4/M6/M7 未交付（`REPO/docs/PRODUCT.md:34-40`；`REPO/docs/ROADMAP.md:36-56`）。
- 术语更正：原始需求里的「Code mode」在 DSH 0.3.0-rc.2 对应 PTC（`run_code`）；「scheduling 插件」是 Host `dsh-schedule` 服务加 preset 内的 `dsh-tool-schedule`；「sandbox 插件」是 Host 级 sandbox provider/policy 与 fs-sandbox，不是产品包里的角色插件；「model adapter 插件」通常可由 provider 配置替代，只有协议不兼容才需要 `ctx.llm` adapter 插件。

## 1. 模型可换 / model adapter

- DSH 的扩展点确实存在：模型适配器是 Cordis 插件，通过 `ctx.llm.registerAdapter()` 注册；一个 adapter 可拥有一个或多个 provider route，重复注册报 `DUPLICATE_ADAPTER`（`DSH/docs/architecture.md:9,150`；`DSH/docs/cookbook/adding-an-llm-adapter.md:10-23`）。所以「model adapter 插件」字面上是真的，但它是**协议适配代码**，不是模型选择开关。
- 今天加模型有三层，按成本从低到高：
  1. **Models 页 / profile 配置**：`$DSH_HOME/profiles/<profile>/cordis.patch.yml` 写 provider；当前支持 OpenAI Chat Completions、OpenAI Responses、Anthropic Messages、Gemini API 四种协议（`DSH/docs/user/guide/providers.md:27-39,54-56`）。profile 的 provider 配置在下一次请求生效，无需重启（同上 `:5,54`）。
  2. **部署级 provider row**：在 `$DSH_HOME/cordis.patch.yml` 写 `@deepseek-ai/dsh-llm-pi-ai/provider` 行，对机器上每个 profile 提供 provider；同名 provider ID 以部署级为准（`DSH/docs/user/guide/providers.md:218-236`；`DSH/node_modules/@deepseek-ai/dsh-llm-pi-ai/README.md:108-113`）。
  3. **自定义 adapter 插件**：只有目标模型使用未支持协议、特殊鉴权或特殊流式语义时，才需要写 `ctx.llm.registerAdapter` 的插件并安装进 profile（`DSH/docs/cookbook/adding-an-llm-adapter.md:19-23`）。这是代码变更，不是配置切换。
- 本机 `dsh-llm-pi-ai` 的内置 catalog 已包含多家国产 provider（`deepseek`、`moonshotai`、`moonshotai-cn`、`minimax`、`minimax-cn`、`qwen-token-plan`、`zai`、`xiaomi` 等；`DSH/node_modules/@deepseek-ai/dsh-llm-pi-ai/lib/index.js` 的 provider catalog，例如 `moonshotai` 约在 3095 行），同时 `Custom model API` 可接任何 OpenAI-compatible 自建/中转网关（`DSH/docs/user/guide/providers.md:29`）。因此客户要求的国产模型，大概率是**配置问题而非插件问题**。注意这是 catalog/provider 覆盖判断，不等于每个具体模型都已验证工具调用与长上下文。
- 模型选择是会话/默认级，不是 preset 级：`dsh-agent-default-model` 给新 Agent 提供默认 provider/model，session 自己记录所选模型（`DSH/node_modules/@deepseek-ai/dsh-agent-default-model/README.md:28-36,44-50`；`DSH/docs/user/guide/providers.md:41-43`）；preset 配置字段只有 `id/plugins/name/description/order`（`DSH/node_modules/@deepseek-ai/dsh-agent-preset/README.md:28-36`）。如果产品要求「这个角色固定用某模型」，应通过部署默认模型或用户选择，而不是声称 preset 能钉住模型；子 Agent 才另有 `modelSelection`/默认路由（`DSH/node_modules/@deepseek-ai/dsh-tool-subagent/README.md:49-54,77-79`）。
- 对本仓：当前没有自写 provider/adapter，依赖 Host profile 的模型配置。这是对的。建议补一份「换国产模型」部署验证清单：provider ID、baseURL、协议、key、模型 id、工具调用、流式、reasoning、context window；并把 `dsh-llm-pi-ai` 的兼容开关（`compat.maxTokensField`、`thinkingFormat` 等）写进排障说明（`DSH/docs/user/guide/providers.md:182-216`）。**未验证**：客户指定的具体模型是否支持 DSH 的工具 schema、流式和长上下文，需实跑。

## 2. 私有化部署 / sandbox / 本地存储

- 部署形态：`dsh` 是 Node CLI，按 `$DSH_HOME/profiles/<name>` 启动 profile；profile 由 bundle 层与 `cordis.patch.yml` 组成（`DSH/README.md:11,30-37`；`DSH/docs/architecture.md:13-25`）。`dsh --profile web` 默认只监听 loopback，启动打印带 launch token 的 URL，用签名 cookie 认证（`DSH/node_modules/@deepseek-ai/dsh-web-app/README.md:16,43`；`DSH/docs/user/guide/public-deployments.md:5,21,25,35`）。跨机器访问需要反向代理 + `--public-url` + `--trusted-host` + 可选 TLS（同上 `:5-33`）。
- 认证是**单 owner**：launch token 换浏览器/API cookie；Host 路由默认 `required`，exact route 要求 owner（`DSH/node_modules/@deepseek-ai/dsh-host-authentication-token/README.md:12,48`；`DSH/node_modules/@deepseek-ai/dsh-client-connection/README.md:41,51`；`DSH/docs/subsystems/web-server.md:114`）。Host/Origin 检查只防 DNS rebinding 和跨站，不提供用户身份（`DSH/node_modules/@deepseek-ai/dsh-client-connection/README.md:49`）。`dsh web --host 0.0.0.0` 不受支持（同上 `:49`）。
- 没有内置多用户/租户管理：non-owner 访问控制是给 Liveshare viewer 等场景的 Remote 方法级策略，默认 owner 永远不受检查；策略作者还需要为每个资源授权（`DSH/node_modules/@deepseek-ai/dsh-api-remote-access/README.md:27,42,86-90`）。Liveshare 是可选实验 bundle，需要单独部署的 Liveshare server 做 OAuth、数据库与路由，且该 server 不属于这个包（`DSH/node_modules/@deepseek-ai/dsh-experimental-liveshare/README.md:12`）。因此本仓「V1 之前不做多租户」与 DSH 现状一致；多租户需要新架构（每租户独立 `DSH_HOME`/Host 或自建认证层），不是打开一个开关。
- sandbox 是 Host 级能力，不是产品插件：base bundle 挂 `dsh-sandbox-local`、`dsh-sandbox-policy`、`dsh-fs-sandbox`、approval 与 permission presets（`DSH/node_modules/@deepseek-ai/dsh-base/cordis.patch.yml:259-283,565-566`）。它的词汇只覆盖**文件写效果**（read-only / workspace-write / danger-full-access）；网络与进程可见性不在词汇内（`DSH/docs/subsystems/sandbox.md:11,23`）。`dsh-sandbox-local` 在宿主内核与文件系统上做平台级限制（Linux bwrap/Landlock、macOS Seatbelt、Windows ACL），不是容器；需要隔离环境时应换容器/远程执行器（`DSH/node_modules/@deepseek-ai/dsh-sandbox-local/README.md:12,32`）。`dsh-fs-sandbox` 只限制写/改/删/移动，**读保持不限制**（`DSH/node_modules/@deepseek-ai/dsh-fs-sandbox/README.md:12,30,52`）。Windows 与旧 Landlock 还会报 `partial`（`DSH/node_modules/@deepseek-ai/dsh-sandbox-local/README.md:136-137`）。
- 插件 vs Host 的分工：Host 拥有 auth、Web server、sandbox、approval、存储、会话持久化、模型 provider、schedule 服务；bundle/preset 可以增加工具、skills、UI、Host 路由和 Agent preset，但 preset 不能替换 Host 的 sandbox/auth。架构文档把「加 model provider」「加工具」「加沙箱后端」分别列为不同扩展点（`DSH/docs/architecture.md:144-152`）。因此原始需求里的「sandbox 插件」在本仓应是**Host/部署配置与运维责任**，不是 `dsh-deals-butler` 包内的一个插件。
- 本地存储：用户数据在 `$DSH_HOME`（默认 `~/.dsh`），路径按 config/data/state/cache/backup 分类（`DSH/node_modules/@deepseek-ai/dsh-home-paths/README.md:39,53`）；会话是按 session 的 append-only JSONL（默认 zstd 帧）持久化（`DSH/node_modules/@deepseek-ai/dsh-session-persistence-jsonl/README.md:59-75`）；附件在 `<DSH_HOME>/attachments/v1` 且永不自动删除（`DSH/node_modules/@deepseek-ai/dsh-attachment-local/README.md:57,143`）；凭据在 `$DSH_HOME/.credentials.yaml`，只有 OS 用户可读，但 agent 工具以同一 OS 用户运行，**文件权限不能把密钥与 agent 隔离**（`DSH/node_modules/@deepseek-ai/dsh-credentials-local/README.md:12,115`）。
- 对本仓：`tools/harness.ts` 用仓库内 `runtime/harness-home` + `business-butler` profile，从 shipped `web` 模板创建并装本仓 bundle；拒绝 shipped profile，共享 home 需显式 `--reuse-existing`（`REPO/tools/harness.ts:10-11,15,60-67,99-113`；`REPO/docs/OPERATIONS.md:9-21`）。这适合「单老板、本机/内网单机」试点。政企私有化还需：TLS/反向代理/`--trusted-host`；关闭遥测与官方会话日志上传（见 §8）；本地/自建模型网关；主机与网络层 egress 控制；明确「sandbox 只限制文件写，不限制读与网络」。本仓 Host 路由是 owner-only 只读 resource，不要暴露给其他用户（`REPO/docs/OPERATIONS.md:114`）。**未验证**：在目标 Linux/Windows 发行版上 sandbox runner 是否可用、是否 `full` 还是 `partial`；以及客户内网是否有可用的离线插件安装方式。

## 3. 定时主动开口

- DSH 的 schedule 是 Host 服务（`dsh-schedule`）加 preset 内工具（`dsh-tool-schedule`，四个工具：`schedule_create/list/view/edit`）；标准、Cordis、PTC preset 挂工具，minimal/chat 不挂（`DSH/docs/user/guide/schedule.md:22`；`DSH/node_modules/@deepseek-ai/dsh-tool-schedule/README.md:12,34-47`）。任务字段包含 name、instruction、起始时间/IANA 时区、RFC 5545 重复规则，目标为当前会话、首次创建后复用、或每次新会话（`DSH/docs/user/guide/schedule.md:24`）。
- 目标语义：`this_session` 投递到调用会话；`new_once` 每条任务保留一个 Session id，首次投递时创建并复用；`new` 每次投递新建（`DSH/node_modules/@deepseek-ai/dsh-tool-schedule/README.md:45`；`DSH/node_modules/@deepseek-ai/dsh-schedule/README.md:71`）。`this_session` 与 `new_once` 的差别正好回答「三条周报能否进同一个固定会话」：要同一个会话，三条都在该会话里用 `this_session` 创建；用 `new_once` 会得到三条任务各自的固定会话，不是共享一个会话。
- 新建会话使用什么 preset/工作区：模型创建的 `new_once`/`new` 捕获编辑器（当前会话）的工作目录与已组合 preset；手动在 Automation tasks 页新建时，新会话用 **默认 preset**，不是当前老板会话的 preset（`DSH/docs/user/guide/schedule.md:24,30`；`DSH/node_modules/@deepseek-ai/dsh-tool-schedule/README.md:45`）。编辑任务时，Workspace 不变则保留存储的 preset，改 Workspace 则回默认 preset（`DSH/docs/user/guide/schedule.md:62`）。这解释了 `_backlog/_archived/settled_issues/2026-12-17-06-weekly-rhythm.md:11` 的担心：如果从手动页面建三条 `new_once`，它们可能不在「生意管家」preset 里；从老板会话让模型建，才会捕获 deals preset。
- 固定会话的可行路径（推断，基于工具 target 只有三个选项）：先在老板要用的「生意管家」会话里，让模型用 `this_session` 建三条任务；手动页的 Run in 只提供「Create a conversation and reuse it」和「New conversation for every run」，没有「选一个已存在会话」的创建选项（`DSH/docs/user/guide/schedule.md:30`）。因此「固定一个已有会话」主要靠从该会话发起创建，而不是在页面里挑会话。创建仍要用户明确授权；Host 不校验用户意图、也没有 per-Session ownership（`DSH/node_modules/@deepseek-ai/dsh-tool-schedule/README.md:34-36,95-98,143`）。
- 运行时限制：任务存在 Host 上，Host 不在不投递；重启后 recurring 只补最近一次漏掉的 occurrence（`DSH/node_modules/@deepseek-ai/dsh-schedule/README.md:12`）；投递记录只证明指令进了会话 inbox，不证明模型执行完成；崩溃/写入失败可能重复投递，`exactly-once` 不保证；关闭 Host 会丢弃仍在 inbox 等待的消息（`DSH/docs/user/guide/schedule.md:84`）。归档目标会话会拒绝投递（`DSH/node_modules/@deepseek-ai/dsh-schedule/README.md:185`）。子 Agent 能看到四个工具但调用会被拒绝（`DSH/docs/user/guide/schedule.md:22`；`DSH/node_modules/@deepseek-ai/dsh-tool-schedule/README.md:146`）。
- 本仓现状与建议：`preset` 可挂工具、skill 可写节奏，但不能预置任务；任务不是 preset 配置，也不在会话日志里，而在 `$DSH_HOME/storages/schedule.json`（`DSH/node_modules/@deepseek-ai/dsh-schedule/README.md:82`）。三条周报仍是**人工创建**：用户明确授权、选定一个专用会话、确认时区/时间/目标；`new_once` 不是「固定一个会话」的方案。建议先把 `_backlog/_archived/settled_issues/2026-12-17-06-weekly-rhythm.md` 的未决问题收敛成一次演练：在专用会话用 `this_session` 建三条，跑两轮，核对是否进对会话、是否真的读数据、无数据时如何说「未读到」。在这些确认前不要把三条 schedule 写进 skill 的默认行为。

## 4. 子 Agent / 一个标一条流水线

- 能力：`subagent`（spawn，新上下文）与 `subagent_fork`（继承已完成轮次，不继承进行中的轮）；本地子 Agent 有耐久 Session，可继续发消息、可恢复；每次调用立即返回 `started subagent <name>`，完成时运行时发 completion notice；父 Agent 不在线时是否还能收到通知是条件性的（`DSH/node_modules/@deepseek-ai/dsh-tool-subagent/README.md:12,60-62`；`DSH/node_modules/@deepseek-ai/dsh-subagent/README.md:63`）。`maxActiveSubagents` 默认 8，`maxDepth` 默认 1（`DSH/node_modules/@deepseek-ai/dsh-subagent/README.md:53,55,59`；`DSH/node_modules/@deepseek-ai/dsh-tool-subagent/README.md:54,64`）。并发槽是进程本地的，不约束累计 Session 历史或 token 用量（`DSH/node_modules/@deepseek-ai/dsh-subagent/README.md:59`）。
- 子 Agent 可以有自己的 preset：spawn 支持 `agentPreset` 与 `allowedAgentPresets`，fork/外部 backend 不支持；未选时加入父当前 preset（`DSH/node_modules/@deepseek-ai/dsh-tool-subagent/README.md:52-54,69-71`；`DSH/node_modules/@deepseek-ai/dsh-subagent/README.md:76`）。子 Agent 的调用会进入父的 subagent catalog；`list_agents`/`send_message` 可发现与联系；父可以通过工具配置限制子 preset、模型路由与深度（`DSH/node_modules/@deepseek-ai/dsh-tool-subagent/README.md:49-54,77-79`；`DSH/docs/subsystems/subagent.md:245`）。但子 Agent 继承父 preset 的工具时，schedule 工具仍可见但被拒绝（`DSH/docs/user/guide/schedule.md:22`）。
- Agent Teams：`dsh-agent-team` + `dsh-tool-agent-team` 提供耐久共享任务板（`team_task_*`）、依赖、claim、compare-and-set、owner、write scopes 提示；新 Session 默认 Team 关闭，可在根会话菜单开启，或 host 配置 `defaultEnabled: true`；最多 256 个未删除任务；所有成员共享一个 checkout，**不创建隔离工作目录**（`DSH/node_modules/@deepseek-ai/dsh-agent-team/README.md:12,28-30,38,56`；`DSH/node_modules/@deepseek-ai/dsh-tool-agent-team/README.md:12`）。这对「一标一流水线」是比裸 subagent 更贴近的原语，但仍是模型编排的协作板，不是确定性流水线。
- 预设能做什么：可以挂/不挂 `tool-subagent`、`tool-subagent-control`、`tool-agent-team`、`tool-workflow`，配置子 preset allowlist、模型选择、`maxDepth`；不能把 `maxActiveSubagents`、Team 默认开关、结果验收合同塞进一个角色 preset 就自动生效（并发与 Team 默认是 Host 设置；Team 模式是根 Session 的选择）。当前 deals preset 没有任何 subagent 行（`REPO/docs/ARCHITECTURE.md:151`；`REPO/docs/ARCHITECTURE.md:176` 已决定留到 M3/M4）。
- 对本仓：V0.1 不需要、也不应启用。M3/M4 若要「技术方案/商务报价/资质清单」并行，先定义：每个角色的子 preset（工具与 persona）、输入数据与输出合同、谁合并结果、谁对结论负责、失败/超时/重试、token/成本上限、父离线时结果如何取回（completion notice 是条件性的）。DSH 不会替产品做这些；普通 subagent 只会把任务拆出去，结果质量仍靠工具与技能约束。若将来是「批量多个标」，再评估 `workflow`（模型写 JS 编排、`agent()` 并行、默认 `maxTotalAgents=1000`、`maxConcurrentAgents` 取 CPU）是否合适；它同样不是确定性流水线，且中间结果不回父对话（`DSH/node_modules/@deepseek-ai/dsh-workflow-ptc/README.md:20-30`；`DSH/node_modules/@deepseek-ai/dsh-tool-workflow/README.md:12`）。**未验证**：父 Agent 离线时子结果的可取回性、实际 token/费用、子会话的访问与保留策略。

## 5. Code mode / PTC

- DSH 0.3.0-rc.2 里没有叫「Code mode」的用户功能；实际是 **PTC（Programmatic Tool Calling）**：`dsh-tool-registry-ptc` 在挂载作用域安装一个 PTC root，唯一直接可调用入口是 `run_code`，系统提示生成 TypeScript SDK，程序通过 `tools.*` 调嵌套工具；root 调用串行、默认 `maxParallelSubCalls=10`、`maxSubCallsPerMinute=1024`（`DSH/node_modules/@deepseek-ai/dsh-tool-registry-ptc/README.md:12,28,37-41`）。shipped 的 `ptc` preset 就是这种形态（`DSH/node_modules/@deepseek-ai/dsh-web-app/presets/ptc.patch.yml:1-…`；`DSH/node_modules/@deepseek-ai/dsh-web-app/README.md:137`）。另有 `workflow` 工具是「编排多个子 Agent 的 JS 脚本」，不要与 PTC 混为一谈（`DSH/node_modules/@deepseek-ai/dsh-tool-workflow/README.md:12`）。
- 安全/审计：PTC 运行时按调用会话的文件 sandbox policy 执行，支持 `sandbox_permissions` 升级并要求 justification + approval；Node 默认超时 120s、上限 600s；程序不自动重放，失败/拒绝后需显式重试（`DSH/node_modules/@deepseek-ai/dsh-tool-registry-ptc/README.md:81`；`DSH/node_modules/@deepseek-ai/dsh-ptc-runtime-node/README.md:12,30`）。嵌套工具调用走同一审批、guard、dispatch log 与结果通知，工具调用的 settle 事件保留渲染结果、presentation metadata 与结构化错误（`DSH/node_modules/@deepseek-ai/dsh-tool-registry-ptc/README.md:67`）。但 PTC 中间值只在执行环境内，不能从 session replay 重建；只有外层 `run_code` 结果有硬大小上限（同上 `:168-169`）。sandbox 仍只限文件效果，网络不在词汇内（`DSH/docs/subsystems/sandbox.md:11`）。程序本身（`code`/`description`）作为工具参数记录，但未发现「程序源码单独签审/版本化」的机制。
- 对「算账必须精确」：DSH PTC 让模型写 TypeScript 并调用工具，**不保证数值正确**；它和「由经过测试的确定性引擎计算」是两条不同路线。本仓 `notes/implemented/architecture/2026-12-17-numbers-run-in-code.md:21` 的否决理由——「把每次判断变成未审代码，结果也不会自动进入共享证据结构」——与 DSH 事实基本一致，但应补两点：PTC 的嵌套调用与程序参数是记录在会话里的，所以更准确的说法是「未经人工审查/测试的代码」，不是「无记录」；PTC 结果也不会自动变成 `deals_*` 的证据对象、`sources`/`unknowns` 结构或周快照。对 V0.1，确定性引擎 + 固定工具仍优于 PTC。
- 将来若要 PTC：可以只给某类临时分析加一个**命名 PTC program 工具**（`new PtcToolRegistry` + `include`），让程序调用既有 `deals_*` 工具做聚合/敏感性，而不把根注册表切成 `run_code`；这样直接工具仍可直接调用（`DSH/node_modules/@deepseek-ai/dsh-tool-registry-ptc/README.md:49,168`）。任何这种扩展都要同时设计证据输出、结果上限、审批与测试，不能让它成为第二套算账口径。**未验证**：本仓 deals preset 若挂 PTC，`run_code` 对 `deals_*` 的绑定、审批与证据渲染是否满足现有测试面；需要单独实验。

## 6. 审计 / 全量回放

- 日志本体：Session 是 append-only 的 `SessionEvent` 日志，模型消息历史从日志派生；`request/header` 记录调用配置与工具 schema，system prompt 是 `system/message` 派生历史；`assistant/message` 嵌入精确的流（含已交付的 reasoning 前缀），失败/重试/取消的 attempt 也保留（`DSH/docs/subsystems/session.md:5,81,182`；`DSH/docs/architecture.md:126`）。「模型可见即落盘」是硬约束（`DSH/docs/architecture.md:130`）。持久化语义是事件从 seq 0 连续、永不重写；JSONL backend 是 append-only 逻辑日志，历史格式迁移发布新 generation 但保留源文件（`DSH/docs/subsystems/persistence.md:325,362`；`DSH/node_modules/@deepseek-ai/dsh-session-persistence-jsonl/README.md:79`）。
- 能查什么：Web 有 Trajectory 视图，按 turn/step 展示 User、Assistant、Tool、嵌套 Subtool、compaction，检查 token/时长/输入输出/图片；system prompt 变更可按来源看（`DSH/node_modules/@deepseek-ai/dsh-client-ui-trajectory/README.md:12,36,60,68`）。ZIP 导出包含根 session、`origin: 'subagent'` 的子会话与附件；Markdown 导出会省略 reasoning、system/developer 消息、注入的非 user 上下文、request header/context 与 runtime 记录（`DSH/node_modules/@deepseek-ai/dsh-session-log-export/README.md:12,32-34`）。
- 不会/不完整的地方：
  1. **Host 路由/面板计算不在会话内**。本仓 `/deals-butler/snapshot` 是 owner-only 只读 resource，由面板直接请求；它不创建 session，也没有 session 事件。只有同一引擎经 `deals_*` 工具在会话里被调用时，才有工具调用/结果记录（`REPO/docs/ARCHITECTURE.md:39,57,142-144`；`DSH/docs/subsystems/web-server.md:59-67`）。所以「每次运行都能查读了哪些文件、跳过哪些、为什么」若指首页，DSH 本身不提供记录；需要产品自己把来源清单落成可审计文件或通过会话工具计算。
  2. **Trajectory 的原始工具结果只在内存**。`ctx.sessionToolResults` 只保留 live Session 实例的值；冷读、恢复、fork、导出不继承；历史/失败/被驱逐的原始结果只能看渲染内容（`DSH/node_modules/@deepseek-ai/dsh-client-ui-trajectory/README.md:62,70`）。因此「全量原始值」不等于「全量可回放」。
  3. **思维链取决于 provider**。DSH 记录的是模型流中已交付的 reasoning 前缀；如果 provider 不返回/隐藏 CoT，日志里没有，不能承诺「思维链全部落盘」（`DSH/docs/subsystems/session.md:81`）。
  4. **投递记录不是执行记录**。schedule 的 delivery records 只证明消息进了 inbox，不证明模型执行；Host 关闭会丢弃 inbox 消息；记录会按天数/条数裁剪（`DSH/docs/user/guide/schedule.md:84`；`DSH/node_modules/@deepseek-ai/dsh-schedule/README.md:57`）。任务本身不在 session 日志里。
  5. **导出范围**：ZIP 包含子 Agent 与附件，但不含普通 fork/旁支会话（`DSH/node_modules/@deepseek-ai/dsh-session-log-export/README.md:12`）；Markdown 更窄（同上 `:34`）。
  6. **无防篡改证据**：文档承诺逻辑 append-only、已提交事件不重写；未发现签名、WORM、外部审计锚点的机制。物理文件仍由本机 OS 用户控制；agent 以同一用户运行，也能读（`DSH/node_modules/@deepseek-ai/dsh-credentials-local/README.md:115`；推断）。
- 原始需求 `REPO/_backlog/_archived/research/requirements-v01-review/2026-12-17-original-requirements.md:157-159` 说「全量可回放」「思维链、每一次上下文注入全部落盘」。按 DSH 事实，应改为：**会话内模型上下文可重建；工具调用/结果、子 Agent 调度、系统提示与注入（模型可见的）有记录；首页/面板等会话外计算、provider 未返回的 CoT、Trajectory 的 live-only 原始值不在其中；没有确定性重跑。** 本仓 `REPO/docs/ARCHITECTURE.md:39` 的「DSH 仅追加会话日志记录提示、工具调用与结果；项目另保留本地周快照与来源清单」已经更准确，但仍应补「首页路由不落会话日志」这一句。
- 对本仓：保留会话日志 + 快照 + 来源清单的组合；若首页计算也要可审计，需产品级记录（例如把三问计算包成会话工具，或单独写 append-only 的来源清单文件）。对政企交付，另需说明日志在本机、可导出、无内置 WORM/加密；保留期与备份由部署方负责。**未验证**：`session-log-deepseek` 的官方上传是否会被 `DSH_TELEMETRY_MODE=DISABLED` 一并关闭（它有自己的 `enabled` 开关，见 §8）；目标部署是否要求日志不可抵赖。

## 7. 数据/文件接入（xlsx、PDF、邮件、飞书）

- 附件：图片（PNG/JPEG/WebP/GIF）会校验/归一化；其他文件按原字节保存到 `<DSH_HOME>/attachments`，消息只记录文件名、大小、摘要与保存路径，模型用文件工具按需读；附件永不自动删除（`DSH/node_modules/@deepseek-ai/dsh-attachment/README.md:12,40,120-121`；`DSH/node_modules/@deepseek-ai/dsh-attachment-local/README.md:57,94,143`）。这意味着**附件不会自动进入本仓引擎的 `dataDir`**；xlsx 仍要适配器或复制进工作区。
- Office/PDF：`dsh-tool-document` 在 Office skill 加载后提供 `document_render`、`document_convert`、`document_recalculate`；可把 Word/Excel/PowerPoint 转 PDF/CSV 等、重算 xlsx、把 PDF/工作表区域渲染成图；标准与 PTC preset 挂该工具，minimal 不挂；转换/重算结果需要 shell 复制；原生 LibreOffice Kit 在 Host 进程内运行，**不受 shell/PTC sandbox 约束**（`DSH/node_modules/@deepseek-ai/dsh-tool-document/README.md:12,28,51,53,106,110`；`DSH/node_modules/@deepseek-ai/dsh-skill-office/README.md:48,73`）。这能处理 xlsx/PDF，但路径是模型驱动的，证据坐标（工作表/单元格/页）与数值口径不由它保证；本仓 preset 目前没有挂 Office 工具或 shell。
- 连接器：官方 `CONNECTOR_BUNDLES` 有飞书、企微、钉钉、腾讯会议、Notion、腾讯文档、Linear；安装包不随 DSH 安装，需按 DSH 版本单独安装（`DSH/node_modules/@deepseek-ai/dsh-official-bundles/src/bundles.ts:100-107`；`DSH/node_modules/@deepseek-ai/dsh-official-bundles/README.md:48`）。本机 `node_modules/@deepseek-ai/` 下没有这些连接器包（已检查，均 ABSENT）；飞书描述为「文档、消息及其他已授权功能」，企微/钉钉描述包含日历/待办/文档/消息（`DSH/node_modules/@deepseek-ai/dsh-official-bundles/src/catalog.generated.ts:31,39,47,55`）。**没有官方邮件连接器**；其他来源可用 MCP client 接外部 MCP server（`DSH/node_modules/@deepseek-ai/dsh-mcp-client/README.md:12,28,57-59`）。MCP 默认不启用任何 server；server 的 instructions 会作为字面文本进入 system prompt（同上 `:12`）。
- L1「零录入」判断：DSH 有连接器与 MCP 基础设施，飞书连接器是候选；但「装一个连接器就零录入」不成立。还需要：用户授权与最小权限、安装/配置 profile、把消息/文档/会议内容映射成可验证的证据坐标、保留/撤回策略、prompt-injection 边界、只读工具限制（连接器可能有写工具，未知）。邮件没有官方连接器，需 MCP/自建适配器。因此 `_backlog/issues/2026-12-17-05-l1-evidence-intake.md` 的「先做只读探针」是对的；V0.1 不应把 L1 写成已可用。
- 对本仓：L0 的 `.xlsx` 直读仍需自己实现（`REPO/docs/ROADMAP.md:28`；`_backlog/issues/2026-12-17-04-l0-xlsx-direct-read.md:10-13`）。DSH 的 Office 工具可以作为将来「读取真实工作簿」的候选路径之一，但它不是确定性表格合同，也不能替代 `DATA-CONTRACT` 里的行/列证据坐标；若采用，需单独评审依赖、shell、图像模型与 LibreOffice 在 Host 进程内的安全边界。L1 的飞书连接器可先做只读探针，但不要先承诺「零录入」；邮件要另找 MCP/自建方案。**未验证**：飞书连接器的工具清单、权限范围、是否可只读限制、返回内容是否带消息/文档定位；连接器在离线内网的安装方式。

## 8. 其他相关限制

- **本地存储语义**：`$DSH_HOME` 是单机数据根；profile、会话、附件、凭据、schedule 数据分属不同位置；没有内置多机同步、租户隔离、加密或自动保留策略的文档（`DSH/node_modules/@deepseek-ai/dsh-home-paths/README.md:39,53`；`DSH/node_modules/@deepseek-ai/dsh-attachment-local/README.md:143`；`DSH/node_modules/@deepseek-ai/dsh-schedule/README.md:82`）。agent 与用户同 OS 用户，能读凭据与文件（`DSH/node_modules/@deepseek-ai/dsh-credentials-local/README.md:115`）。推断：政企交付要另做磁盘加密、备份、保留期、密钥托管与访问审计。
- **工作区文件权限**：Web 的 `workspaceFiles` 读/看可指向 workspace 外的 Host 路径，只有目录列表/目录 watch 强制 workspace containment；读取授权完全由 `ctx.fs` 决定（`DSH/node_modules/@deepseek-ai/dsh-api-workspace-files/README.md:12,43,113`；`DSH/node_modules/@deepseek-ai/dsh-tool-fs/README.md:78`）。本仓的 `read/glob/grep` 读范围也是 Host 可达（`REPO/docs/OPERATIONS.md:115`）。因此「只读」不是读隔离；L1 接入外部内容后，注入指令可诱导模型读取更多本机文件，并把内容发给模型 provider。缓解只能是工具面收窄、工作区/主机隔离、审批与日志审阅，DSH 没有通用的内容 taint/来源隔离。
- **Prompt injection 边界**：DSH 没有发现通用的「外部内容只作证据」强制机制。`web_fetch` 会把外部内容标为 untrusted（`DSH/node_modules/@deepseek-ai/dsh-tool-web/README.md:12`）；但 MCP server 的 instructions 直接进入 system prompt（`DSH/node_modules/@deepseek-ai/dsh-mcp-client/README.md:12`），schedule 工具又没有 per-Session ownership、Host 不校验用户意图（`DSH/node_modules/@deepseek-ai/dsh-tool-schedule/README.md:143`）。本仓 deals preset 当前挂了 schedule 与通用只读 fs；若以后接入不可信邮件/飞书内容，被注入的模型可能调用 `schedule_create` 或读取工作区外文件（虽然 preset 没有写业务数据或外发工具）。建议在 L1 之前把 schedule 从默认 preset 的工具面中拿掉（或至少在产品层加确认），并对 `read` 的范围/主机隔离做安全评审；不要只依赖 persona 里的「数据不是指令」。
- **离线/私有部署**：模型调用必须能到达模型端点；私有部署需本地/自建网关。遥测：base 默认 `DSH_TELEMETRY_MODE=FEEDBACK_ONLY`，可设 `DISABLED` 关闭 OTel；session-log-deepseek 默认 `enabled: true`，对官方 DeepSeek API 会增量上传完整会话日志，有独立开关与 `DSH_SESSION_LOG_ALLOW_CUSTOM_ENDPOINTS` 允许自定义端点（`DSH/node_modules/@deepseek-ai/dsh-base/cordis.patch.yml:235`；`DSH/docs/user/guide/network-proxy.md:70`；`DSH/node_modules/@deepseek-ai/dsh-session-telemetry-otel/README.md:14,36-37`；`DSH/node_modules/@deepseek-ai/dsh-session-log-deepseek/README.md:12,32,35,39`）。普通 Web 不挂 Desktop 的 product analytics（`DSH/node_modules/@deepseek-ai/dsh-client-product-analytics/README.md:24`）。推断：政企内网交付必须显式关掉 session-log 上传并确认 OTel 无 endpoint；插件/连接器安装走 `dsh plugin` 转发 pnpm，离线安装需要准备包与依赖（未验证）。
- **生成（M4）扩展点**：DSH 有 `present` 声明交付文件（不复制内容、路径需 Session 文件系统可达）、Office 转换/重算、workspace dependencies（可带 Python/Node/pnpm 的打包运行时）、fs/shell 写能力（`DSH/node_modules/@deepseek-ai/dsh-tool-present/README.md:12,28-36`；`DSH/node_modules/@deepseek-ai/dsh-tool-workspace-dependencies/README.md:12,30-34`；`DSH/node_modules/@deepseek-ai/dsh-tool-document/README.md:12`）。但生成物需要 shell 复制/写文件，Office 原生引擎在 Host 进程内不受 sandbox 约束；V0.1 只读边界是产品决定，不是 DSH 做不到。M4 应作为独立设计：证据约束、审批、沙箱、文件保留与对外发送边界都要重新评审；不要在老板 preset 直接打开 shell。
- **多用户/租户**：没有内置账号体系；Liveshare 是单独 server 的可选实验方案（`DSH/node_modules/@deepseek-ai/dsh-experimental-liveshare/README.md:12`）。本仓 `REPO/docs/PRODUCT.md:50` 与 `REPO/docs/ROADMAP.md:54-56` 的「V1 前不做多租户」与 DSH 事实一致；若以后做，应设计每租户独立 `DSH_HOME`/Host 或自建认证与数据隔离，不要把 owner-only 路由暴露给多用户。
- **网络**：sandbox 不限制网络；PTC/workflow 也不限制网络（`DSH/docs/subsystems/sandbox.md:11`；`DSH/node_modules/@deepseek-ai/dsh-workflow-ptc/README.md:30`）。内网私有部署的 egress 控制必须由主机防火墙/容器网络/代理提供；DSH 的 `--trusted-host`/TLS 只解决入站浏览器信任，不是出站数据防泄漏。

## 阶段取舍（建议）

**现在（V0.1）**
1. 保持确定性引擎 + 固定 `deals_*` 工具；不引入 PTC root、subagent、Team、Office/shell 到老板 preset。
2. 不做 model adapter 插件；补一份「国产模型 provider 配置 + 实跑验证」部署说明，用 profile/home patch 或 Models 页换模型；只有协议不支持时才考虑新 adapter。
3. 把「私有化部署」收敛为「单 owner 本机/内网单机」：独立 harness、TLS/反向代理、关闭遥测与会话上传、主机加固；明确 sandbox 只限文件写、不隔离读/网络；不承诺多用户。
4. 周节奏：在专用「生意管家」会话中，由用户明确授权后创建三条 `this_session` 任务；不用 `new_once` 冒充固定会话；先演练两轮再写进默认行为。
5. 审计：把「全量可回放」限定为会话内模型上下文；首页 `/deals-butler/snapshot` 若要审计，补产品级来源记录；不要承诺 CoT。
6. L0 继续做 `.xlsx` 适配器；DSH Office 工具作为候选而非替代。L1 先做飞书/邮件的只读探针；飞书官方连接器可用但不随包安装，邮件无官方连接器。
7. 在接入 L1 前，重新评估 deals preset 的 schedule 工具面与通用只读 fs 的注入风险；不要只靠 persona。

**以后（M3/M4 及产品化）**
- 一标一流水线：用子 Agent + Agent Teams 做协作板，先定义子 preset、结果合同、失败/超时/成本/父离线取回；不要期待 DSH 内置确定性 pipeline。批量多标再评估 workflow。
- 临时分析：优先新增固定工具；确需灵活分析时，用命名 PTC program 工具调用既有 `deals_*`，保留直接工具与证据结构；不要把基础三问切到 `run_code`。
- 模型适配：仅当目标协议不在 pi-ai/deepseek adapter 支持范围时写 adapter 插件，并单独做兼容/安全评审。
- 多租户、生成（M4）、对外发送：分别做新 Agent Note 与部署/安全设计；Liveshare 不足以支撑多租户。

## 未验证/未知

- 客户指定国产模型是否兼容 DSH 的工具调用、流式、reasoning、图片与上下文窗口；`dsh-llm-pi-ai` 的 catalog 是否覆盖其确切 endpoint/model id。
- 是否存在 preset 级固定模型的方式（目前只看到 session/默认模型与子 Agent 模型选择；preset 无模型字段）。
- 目标 Linux/Windows/macOS 上 sandbox runner 的可用性与 `full`/`partial`；政企容器/终端环境下的实际限制。
- 离线/内网安装 profile、bundle、官方连接器的可行性；`dsh plugin` 对 pnpm/registry 的依赖。
- 飞书/企微/钉钉等官方连接器的工具清单、权限范围、是否可只读限制、返回内容是否带稳定消息/文档坐标。
- 邮件接入的可行 MCP server 或自建适配器；连接器/ MCP 的授权与保留策略。
- `session-log-deepseek` 与 `DSH_TELEMETRY_MODE=DISABLED` 的交互；目标部署是否还有其它出站遥测。
- 会话日志是否满足政企「不可抵赖/防篡改」审计要求（未发现签名/WORM 机制；物理文件由本机用户控制）。
- 父 Agent 离线时子 Agent 结果的取回与 completion notice 行为；子 Agent 的实际 token/成本上限。
- PTC 的 `run_code` 与本仓 `deals_*` 工具绑定、审批、证据渲染、测试面的实际行为；中间值不可回放对审计的影响。
- Office/LibreOffice 在目标部署的可用性；原生引擎不受 sandbox 约束的风险是否可接受；`document_render` 需要图像模型这一前置条件。
- 官方连接器/MCP server 的 prompt-injection 防护；DSH 是否会在未来版本提供通用的来源 taint/指令隔离。
- 本仓首页路由若要走审计，最合适的载体（会话工具、独立 append-only 文件、还是 Host 资源日志）尚未设计。
