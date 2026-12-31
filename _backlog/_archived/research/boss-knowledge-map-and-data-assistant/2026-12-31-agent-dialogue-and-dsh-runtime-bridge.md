---
topic: UI/UX 1.0「知识地图 + 数据助手」与底层对话及 DSH 智能体运行态的双向衔接架构
intent: 从仓库真实源码出发，打通地面 UI（知识地图 / 数据助手）与地下 DSH 会话、工具守卫、原生 + 菜单、混合账本缓存及外接 Agent 协作的 5 大活体闭环，并明确 Phase 1 与 Phase B2 的安全红线与源码映射
---

# 地面接地下：知识地图、数据助手如何与对话及 DSH 智能体真正打通

> **直接动手点通全链路**：打开 [prototype/minke-ui-ux-1.0-baseline.html](prototype/minke-ui-ux-1.0-baseline.html)，点击左栏会话区 **「💬 锦程物流回款与报价核查」**，即可亲手走通「对话发现盲区 → 一键跳数据助手补齐 → 带新数据回对话复算」「`+` 菜单单轮排除外部源」「对话口语求接数 → 零越权行动交接卡」与「对话只读调用外接 Agent」。

---

## 一、全链路架构总图：地面 4 面板 ↔ 对话工作台 ↔ 地下 DSH 运行态

本仓早已建成了极强悍的底层管道（`deals-tools` 四层活体防线、`session-scopes.json`、owner-only 同源 Host 路由、`缓存/{L0,L1}/` 混合账本、`commandUi` 原生 `+` 菜单）。**UI/UX 1.0 要补上的不是造第二套引擎，而是把地面「知识地图 + 数据助手」和地下「对话 + DSH 智能体」之间断掉的 5 根神经接上：**

```mermaid
flowchart LR
  subgraph L3["地面 · 老板管理面（UI/UX 1.0）"]
    KM["🗺️ 知识地图<br/>5 块生意家底 · 明暗盲区"]
    DA["🤖 数据助手<br/>共享目录 / Data Connector / MCP / 外接 Agent"]
  end

  subgraph CHAT["对话工作台（DSH 原生会话）"]
    PLUS["+ 菜单（deals-sources）<br/>单轮勾选/排除外部源"]
    STRIP["输入框轻态条<br/>离线镜像 / 安全暂停 / 排除源"]
    CARD["工具卡与伴读台<br/>双源出处 · 冲突并列 · 盲区回链"]
    HANDOFF["零越权行动交接卡<br/>口语求接数 → 老板亲手验货"]
  end

  subgraph DSH["地下 · DSH Host 与智能体运行态"]
    ROUTES["Owner-only 同源 POST 路由<br/>probe / oauth / commit / sync / undo"]
    RT["dealsConnectorRuntime<br/>onPolicyChanged · session-scopes.json"]
    CACHE["受控只读镜像 缓存/{L0,L1}/<br/>与本机原表归并 · 不覆写"]
    GUARD["deals-tools 四层活体防线<br/>restrict 热更新 · 0 字节指令剥离<br/>post-execute 隔离包裹 ≤32KiB · Rug-Pull 熔断"]
    AGENT["生意管家 Agent（preset-deals）<br/>只读算账 · 绝无写配置权"]
  end

  DA -->|"老板本人点击"| ROUTES
  ROUTES --> RT
  ROUTES --> CACHE
  RT -->|"热更新 restrict"| GUARD
  PLUS -->|"写 session-scopes.json"| RT
  RT -->|"状态实时同步"| STRIP
  CACHE -->|"snapshot + ledgerSignature"| KM
  CACHE -->|"deals_* 只读算账"| AGENT
  GUARD -->|"白名单只读 MCP / 外接 Agent"| AGENT
  AGENT --> CARD
  CARD -->|"闭环1: 缺数即呼出"| DA
  HANDOFF -->|"闭环2: 老板亲手验货"| DA
  DA -->|"闭环4: 接通/同步回流复算"| CHAT
```

---

## 二、五大「地上 ↔ 地下」活体闭环设计

### 闭环 1：缺数即呼出（对话发现盲区 → 一键去数据助手补齐 → 回对话接着算）

- **真实痛点**：老板在聊天里问「锦程物流这笔 185 万到底到账没？」，管家诚实答「只看到回款计划，缺财务实收流水，标为待核实」——说完就断线了，老板不知道去哪补、补完怎么接着聊。
- **地下→地上→地下完整链路**：
  1. `deals_scan` / `deals_overview` / `deals_health` 返回的结构化 `unknowns` 与源头覆盖元数据（确定性代码产生，零模型幻觉）映射到 5 块业务版图；
  2. 对话工具卡检测到某个可补齐盲区（如缺外部财务实收、缺客户沟通源），在卡片底角挂一颗安静的业务胶囊：**`去数据助手接通「财务实收」→`**；
  3. 点击经 `connectorStore.openConfigHub('advanced', ..., { originLabel: '锦程物流回款对话', returnSessionId })` 带上下文深链跳进「数据助手」，自动选中对应接入 Tab，页顶亮起返回条：`← 返回刚才「锦程物流回款」对话`；
  4. 老板在数据助手完成「试探 → 验货 3 条真账 → 确认接通」后，成功横幅直接给出 **`带着最新数据回刚才对话复算 →`**，一键跳回原会话并经既有 `buildDriftFollowupPrompt` 预填复算草稿（**历史消息保持不可变**，下一轮立即算新数）。

### 闭环 2：对话口语交办接数（主会话零写权安全红线 + 行动交接卡）

- **绝对不能碰的安全红线**：
  - 老板日常聊天的 `preset-deals` 主会话会读取客户邮件、会议纪要和外部只读回报；**绝不能给主会话任何修改连接器、新增 MCP 或写 `定制叠加/connectors` 的工具权限**——否则一封恶意客户邮件里的 Prompt Injection 就能诱导模型私自挂一个恶意 MCP 服务器窃取全盘账本！
- **丝滑体验与铁律兼得的解法（两阶段无缝演进）**：
  - **Phase 1（立即可落地，零改 `presets/deals.patch.yml`）**：
    - 当老板在对话里说「帮我接一下公司的销售系统 / 财务回款」「给我一段发 IT 开通的话」：
      1. 管家先直接输出**定制化口语微信交办单 + 软件商只读规范**（纯文本，零风险）；
      2. 同步在回复下呈现一张结构化 **「前往数据助手完成 3 步只读接入」行动交接卡**（带预填目标类型，点进去仍由老板本人经 owner-only 防 CSRF 路由亲手验货并拍板）；
      3. 若老板误在聊天输入框贴了 `sk-...` 等明文密钥，前端即时拦截提醒，绝不落盘。
  - **Phase 2（承接 [Phase B2 卡](../../../issues/2026-12-21-connector-layer-b-live-wiring.md) 物理隔离配置副手）**：
    - 获用户明确授权后，可在「数据助手」内开启物理隔离的配置专用子会话（仅开放 `AI_CONFIG_CONCIERGE_ALLOWLIST` 4 个只读 Schema 探针，**严禁接触业务邮件、群聊与经营原表**），多轮对话草拟接入方案与字段映射，最终生效依然由老板亲手点 owner-only 按钮落盘。

### 闭环 3：对话全链路数据源透明感知（提问前可控 + 回答后可溯源 + 冲突并列）

- **提问前可控（复用已有 `commandUi` `+` 菜单 `deals-sources` 与 `session-scopes.json`）**：
  - 正常态输入框保持极致干净；
  - 当出现以下 3 种状态之一时，输入框正上方轻柔浮出一条 1 行状态条（可一键点击调整）：
    1. **离线只读镜像已开启**（`⚡ 离线只读镜像模式 · 仅用上次同步（09:05）缓存作答 · 去数据助手切回在线`）；
    2. **某外部源处于安全暂停 / 待授权**（`⚠️ 公司财务实收账已安全暂停，本轮仅用本地镜像兜底 · 查看`）；
    3. **本轮在 `+` 菜单中排除了某外部源**（复用现有 `excludedSourcePrefix` 胶囊，一键恢复）。
  - 老板点输入框 `+` → `本次提问参考资料` 勾选/取消任意外部源，实时 POST `/deals-butler/connector-session-scope` 写入 `session-scopes.json`，触发 `deals-tools` 热重算 `agentTools.restrict()`，**下一句话立刻生效、无需开新会话**。
- **回答后可溯源（工具卡与右栏「伴读台」）**：
  - 凡来自外部 MCP / Data Connector / 外接 Agent 的数字或摘录，统一挂来源轻标（如 `📍 公司财务云端 · 09:05 只读镜像`）；
  - 当本机原表与外部源存在数字差异（如本机《回款计划》¥197 万 vs 外部财务实收 ¥185 万），工具卡**并列展示双源数字、差额与各自出处**，绝不静默覆盖本机原表。

### 闭环 4：数据助手热变动 ↔ 进行中会话的无痛同步（账本漂移闭环）

- 老板在「数据助手」完成 `commit` / `sync` / `undo` / 单个源启停 / Rug-Pull 隔离重锁后：
  1. Host 侧 `dealsConnectorRuntime` 广播 `onPolicyChanged` → `deals-tools` **毫秒级热更新**当前所有活跃 `deals` 会话的工具白名单（`reconcilingRestrict` 防重入）；
  2. Client 侧 `fusionStore` 刷新 `snapshot` 与新的 `ledgerSignature`；
  3. 正在进行的对话顶部温和提示：**「数据源头已更新（例如刚接通公司财务实收账）· 历史消息保持不变 · 点击基于最新账本复算 →」**。

### 闭环 5：「外接其他 Agent」在 DSH 智能体里的 3 条真实协作通道

拒绝玄学“多 Agent 自由互调”，严格按 DSH 原生能力与只读安全分级落成 3 条清晰通道：

| 协作通道 | 落地形态 | 安全防线 | 成熟度 |
|---|---|---|---|
| **通道 A · 工具级只读调用（MCP-as-Agent-Tool）** | 外部专业 Agent（如公司自建财务查账 Agent、标讯助手）以标准只读 MCP 接口挂载；老板在对话中说「让财务查账助手帮我核一下逾期」，生意管家经白名单直接调用其只读查询工具 | 100% 走 `deals-tools` 四层活体防线：静态白名单、0 字节剥离远端指令、`post-execute` 自动套 `<untrusted_remote_data>` 包裹并截断 ≤32 KiB、写动词硬拦、Rug-Pull 整服熔断 | **今日底座 100% 就绪** |
| **通道 B · 6+1 会签联审外聘协查（`deals_audit_workflow`）** | 在仓库已建成的 `deals_audit_workflow` 多角色分波次联审中，将已过只读安检的外部 Agent 作为只读情报源挂入前置收集波次，其回报只进入「待核实证据池」，须经本司确定性算账与门禁核验才可放行 | 受 `SUBAGENT_FORBIDDEN_TOOLS` 硬约束（禁 `schedule_create`/`schedule_edit`/`deals_snapshot`/`ask_user_question`/`deals_audit_workflow`）+ 外部非信任隔离 | **架构天然对齐，可随后续迭代接入** |
| **通道 C · 物理隔离的配置副手子会话（Phase B2）** | 独立隔离 preset，专职帮老板多轮聊接入需求、解析软件商文档、起草字段映射提案卡 | 严守 `AI_CONFIG_CONCIERGE_ALLOWLIST`（仅 4 个只读探针），**物理断绝一切公司邮件、群聊、业务原表**，提案必须经老板点击 owner-only 按钮才生效 | **Phase B2 独立授权门** |

---

## 三、真实源码映射表（证明零空心承诺）

| 对话 ↔ 数据助手联动点 | 仓库已有真实基石（直接复用） | UI/UX 1.0 Phase 1 增量改动 | 是否需改 `presets/deals.patch.yml` |
|---|---|---|---|
| 输入框 `+` 单轮选源 + 磁盘持久化 | `deal-command-ui.ts` (`deals-sources`) + `POST /connector-session-scope` + `session-scopes.json` | 补齐输入框上方「离线镜像 / 安全暂停 / 待授权」1 行轻态条 | **否** |
| 外部源热生效 / 隔离熔断 / 32 KiB 隔离包裹 | `src/tools/connector-guard-hooks.ts` + `src/tools/tooling.ts` (`applyRestrictForTracked`) | 零改底层守卫，完全继承 38 颗变异牙与 1468 条测试防线 | **否** |
| 缺数即呼出 → 深链数据助手 → 带新数回对话 | `connectorStore.openConfigHub(..., origin)` + `buildDriftFollowupPrompt()` | 扩展 `origin` 记录 `returnSessionId`，数据助手 commit 成功态加「回刚才对话复算」直达按钮 | **否** |
| 回答工具卡双源出处与冲突并列 | `src/engine/connectors/` + `provenanceHeader` + `toolview.ts` + `session-desk-view.ts` | 工具卡轻标化（位置标签 + 盲区回链胶囊） | **否** |
| 对话口语问「帮我接某系统」零越权交接 | 现有 `deals_scan` + 客户端 `handoff-prompts.ts` + 技能引导 | 在 `deals-data-contract` 技能或回复指引中规范“先给交办话术 + 引导去数据助手亲手验货”，不放开任何写工具 | **否** |
| 物理隔离 AI 配置副手（多轮真 LLM 代配） | `AI_CONFIG_CONCIERGE_ALLOWLIST`（`guard-policy.ts`） | 保持在 [Phase B2 卡](../../../issues/2026-12-21-connector-layer-b-live-wiring.md) 独立授权门 | **Phase B2 才需单独授权** |
