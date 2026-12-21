---
status: 已结
opened: 2026-12-21
---

# 02：连接器只读接入、混合账本引擎与双视角配置舱（含 AI 代配顾问）

> 立卡：2026-12-21 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [连接器只读接入、混合账本内核与双视角配置舱（Layer A）Note](../../../notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md) · [guard-policy.ts](../../../packages/dsh-deals-butler/src/engine/guard-policy.ts) · [connector-mapping.ts](../../../packages/dsh-deals-butler/src/engine/connector-mapping.ts) · [l1.ts](../../../packages/dsh-deals-butler/src/engine/l1.ts) · [tooling.ts](../../../packages/dsh-deals-butler/src/tools/tooling.ts) · [host/index.ts](../../../packages/dsh-deals-butler/src/host/index.ts) · [tools/export-overlay.ts](../../../tools/export-overlay.ts) · [client/index.ts](../../../packages/dsh-deals-butler/src/client/index.ts) · [cockpit-dock.ts](../../../packages/dsh-deals-butler/src/client/cockpit-dock.ts) · [connector-model.ts](../../../packages/dsh-deals-butler/src/client/connector-model.ts) · [connector-intake-view.ts](../../../packages/dsh-deals-butler/src/client/connector-intake-view.ts) · [config-bay-view.ts](../../../packages/dsh-deals-butler/src/client/config-bay-view.ts) · [locales.ts](../../../packages/dsh-deals-butler/src/client/locales.ts) · [styles.ts](../../../packages/dsh-deals-butler/src/client/styles.ts) · [probes/overlay-dump-smoke.ts](../../../probes/overlay-dump-smoke.ts) · [probes/v2-page-e2e.ts](../../../probes/v2-page-e2e.ts) · [验证记录](../../../docs/verification/VERIFICATION.md)

**问题与期望结果：** 纯本地 `生意管家/` CSV 目录在真实公司日常里两周就会断更，退化为「演示态惊艳、上手即弃」；而若直接给模型开裸 CLI 或把 `MCP / BigInt / 写拦` 堆栈砸在老板屏幕上，又会要么击穿 V0.1 只读红线、要么吓跑不懂技术的老板。期望在 [Issue 01](2026-12-21-01-executive-shell-cockpit-and-connector-seams.md) 已落地并预留的 **Seam #1–#5 五条接缝**上纯增量生长（**零推倒重写 01 界面、绝不在左导航加一级连接器项**），交付加固后的只读防火墙与混合账本引擎、严格零黑话的老板层增量、第 2 层「常用资料接入」与物理隔离的第 3 层「双视角配置舱（隔离版 AI 代配顾问 × IT 高级控制台）」。
**当前情况：** Layer A 已于 2026-12-21 按用户授权自主落地收口：只读防火墙与 `dsh-mcp-client`（`maxInstructionBytes: 1`）默认行模式、零依赖混合账本映射与 L1 封顶、`hybridSources` Host 摘要、31 个官方 slot（含根 `shell.overlay` `deals-connector-overlay`）、Layer 2 常用接入（3×2 对称网格）与 Layer 3 双视角配置舱（AI 代配顾问 × IT 4 舱）全部就绪；经三轮独立非实现者对抗审计（首轮 2 P0 + 6 P1 + 6 P2、二轮 0 P0 + 1 P1 + 4 P2 全部先红后绿修复，终审 `PASS (0 P0 / 0 P1 / 0 P2)`），全部门禁与 5 项探针退出 `0`。
**未决问题：** Layer B（真实企业 OAuth 凭证、写入已有/共享 profile、改 `presets/deals.patch.yml`、把 `schedule` 叠加到非信任远端源、真实远端 LLM 驱动 AI 代配多轮会话、`scan.ts`/`health.ts` 接入远端 `aliases`/`caps` 与真人老板可用性签收）继续保持为按户独立授权门，已诚实列在 `unverified`。
**下一步：** 已归档收口；Layer B 待用户按户提供授权后再另立卡执行。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [默认拒绝 MCP 守卫与定制端口](../../../notes/implemented/architecture/2026-12-19-default-deny-mcp-guard-and-customization.md)：延续单调默认拒绝、camelCase 写动词强拦、`load_tools` 原子校验与明文密钥零回显；本卡在其上做增量加固（默认 `@deepseek-ai/dsh-mcp-client` `maxInstructionBytes: 1`、opt-in `dsh-mcp-manager/server` 带告警、fail-closed `toolCatalogHashes`、+20 写动词与 `add`、CJK/全角/`github_pat_` 密钥拦截、默认拒绝 `sessionConnectorScopes`、闭集 `AI_CONFIG_CONCIERGE_ALLOWLIST`）。
  - [L1 本地只读导出](../../../notes/implemented/architecture/2026-12-17-l1-local-export-evidence.md)：复用既有 `原始资料/L1/`、`来源状态.json` 与 `/deals-butler/evidence`，并保留真实远程来源的权限/保留期/撤回/Prompt Injection 评审门（Layer B）。
  - [V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md) & [数字由代码算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)：绝不给 `preset-deals` 开裸 `bash`，绝不让模型读原始 MCP JSON 心算毛利/缺口。
  - [隔离验证与 profile 操作授权](../../../notes/implemented/process/2026-12-17-harness-authorization-boundary.md)：严禁未经授权写入 `$DSH_HOME/.credentials.yaml`、已有/共享 profile 或 `presets/deals.patch.yml`。
- **已确认上游缺口（严格按官方边界处理）：**
  - **缺口 #3A**（`@deepseek-ai/dsh-cli-account/README.md`）：`ctx.cliAccounts` 缺受控只读执行 API 且无条件注入模型 `<name>:cli` Shell 上下文 → Tier 2（飞书/企微/钉钉/腾讯会议）绝不开裸 `bash`，只走只读 MCP 包装或 Host 受控适配。
  - **缺口 #3B**（`@deepseek-ai/dsh-client-ui-connectors/README.md`）：连接器管理 UI 耦合在 `plugins.tab` → 继续禁用 `ui-plugin-manager`，自建轻量第 2/3 层视图并复用已解耦的 `connector.account` Component Factory 与 `ctx.remote.mcpManager` / `ctx.remote.connectors`。

### 落地上下文与研究索引（开工必读）

- **研究与原型**：[统一界面演进与 5 条预留接缝契约](../../research/connector-data-intake-and-hybrid-ledger/2026-12-21-unified-ui-evolution-and-seams.md) · [连接器研究题名页](../../research/connector-data-intake-and-hybrid-ledger/README.md) · [主研究文档](../../research/connector-data-intake-and-hybrid-ledger/2026-12-21-connector-data-intake-and-hybrid-ledger.md)（重点 §八 7 项深推、§九 三层分家、§十 AI 配置助手隔离、§十一 四轮精雕）· [四轮精雕离线原型](../../research/connector-data-intake-and-hybrid-ledger/prototype/hybrid-connectors-prototype.html) · [原型说明与迁入边界](../../research/connector-data-intake-and-hybrid-ledger/prototype/README.md)。
- **仓内现行文件**：[guard-policy.ts](../../../packages/dsh-deals-butler/src/engine/guard-policy.ts) · [tooling.ts](../../../packages/dsh-deals-butler/src/tools/tooling.ts) · [l1.ts](../../../packages/dsh-deals-butler/src/engine/l1.ts) · [evidence.ts](../../../packages/dsh-deals-butler/src/engine/evidence.ts) · [table-specs.ts](../../../packages/dsh-deals-butler/src/engine/table-specs.ts) · [host/index.ts](../../../packages/dsh-deals-butler/src/host/index.ts) · [toolview.ts](../../../packages/dsh-deals-butler/src/client/toolview.ts) · [session-fusion.ts](../../../packages/dsh-deals-butler/src/client/session-fusion.ts) · [customization-view.ts](../../../packages/dsh-deals-butler/src/client/customization-view.ts) · [probes/overlay-dump-smoke.ts](../../../probes/overlay-dump-smoke.ts)。
- **前置依赖**：[Issue 01](2026-12-21-01-executive-shell-cockpit-and-connector-seams.md)（已于 2026-12-21 落地归档）；全部 UI 扩展点只挂载到 Seam #1–#5。

## 方案与取舍

### Layer A（核心交付 — 零真实企业凭证、不改 `presets/deals.patch.yml`）

1. **只读安全引擎加固（`src/engine/guard-policy.ts` & `src/tools/tooling.ts`）：**
   - `generateCordisOverlayYaml()` 演进为 `@deepseek-ai/dsh-mcp-manager/server` 单行格式（交 `probes/overlay-dump-smoke.ts` 实跑真实 `dsh --dump-config` 校验）；
   - `WRITE_VERB_PATTERN` 补充 20 个常见副作用动词（`publish / dispatch / broadcast / notify / comment / assign / commit / merge / purge / wipe / destroy / reset / lock / unlock / schedule / book / reserve / charge / bill / invoice`）；
   - 托管 MCP 行默认强制 **`maxInstructionBytes: 0`**（封堵 `dsh-mcp-client` 默认 32KB `serverInfo.instructions` 注入面）；
   - `readonly-guard-policy.json` 增加 **`toolCatalogHash`**（SHA-256 锁定已批准工具名/描述/参数 Schema，漂移即暂停该工具并要求重新核验，防 Tool Rug-Pull）；
   - 基于 `ctx.tools.guard(exec)` 与 `exec.agent.session` 实现会话级 `sessionConnectorScope` 拦截，冻结全局 MCP 工具 Schema 前缀实现**零 KV-Cache 击穿**。
2. **混合账本内核与双平面桥接（`src/engine/` & `src/host/`）：**
   - **L0 异构表映射器**（`数据源映射.json`）：自动预匹配草稿 + 前 3 行 BigInt 干跑（严拦 `万元` vs `元` 10,000× 错配）+ 缺列保「待核实」（严禁填默认是/否）；确认后 100% 确定性代码运行，零 LLM 介入；
   - **显式 `实体别名` 与跨源数字冲突仲裁**：延续 `l1.ts` 严格单命中规则，新增需人工确认的别名表；L0 冲突按「较新已核验连接器 > 较旧本地 CSV」处理，**严禁静默覆盖或求平均**；
   - **双平面桥接**：写入 `缓存/L0/` + 复用既有 `原始资料/L1/`、`来源状态.json` 与 `/deals-butler/evidence` 的条目诚实标「已入混合账本」；会话临时直查标「实时云端直查（未入账本算账）」；
   - **SWR 秒开、离线缓存与拉取封顶**：首屏 `< 200ms` 读上次已核验缓存，单源超时隔离降级；显式「离线模式」保留本地与已核验缓存并灰化云端直查开关；L1 单商机检索硬封顶 **近 30 天 / 最多 5 段 / ≤2 MiB**。
3. **Layer 1 增量挂载到 Issue 01 接缝 + 零黑话门禁（绝不重画 01 外壳）：**
   - **Seam #1**（左下护照）：原位扩展 `LedgerSourceSummary[]` → 安静摘要 `已连 N 处资料 · 只读保护中` + 低调 `⚙` + `管理常用资料来源 →` + `进入高级配置舱 →`；
   - **Seam #2**（Hero 与分段 `+` 菜单）：`+` 菜单顶部填入会话级「本次查哪些资料」开关（离线态保留云端源并灰化标缓存时间戳）+ `接入更多资料来源 →`；Hero `inlinePromptSlot` 仅首次同步轻问 1 句人话单位确认；卡片按需填充平静冲突注记、缓存标或待核实重授权入口；
   - **Seam #3**（左上分体速启舱）：**零结构改动直接继承**；
   - **Seam #4**（`deals-evidence` & `deals-dossier`）：点亮远端来源头（平台、拉取时间、只读核验、回跳原平台、外部非信任提醒）与 `会议原文 ｜ 口径对比` 双页签；接通待核实行「重连某源，仅补查本单近 30 天 →」；
   - **老板层零黑话 E2E 门禁**：自动化断言 Layer 1 与 Layer 2 严禁出现 21 项技术黑话（`MCP`、`CLI`、`BigInt`、`血缘`、`Schema`、`streamable-http`、`${credential:`、`放行`/`写拦`、`.json`/`.csv`、`CRM`、`锚点`、`全库`、`搬迁`、`实体别名`、`跨源仲裁`、`缺口 #3A` 等）。
4. **Layer 2「常用资料接入」与 Layer 3「双视角配置舱」（经 Seam #5 统一入口进入，不加左导航一级项）：**
   - **Layer 2（第一类界面，100% 老板大白话）**：可交互本机文件夹卡 + 5 个常见中文办公软件（腾讯文档、企业微信、飞书、钉钉、腾讯会议，复用 `connector.account` Factory 五态）+ 第 6 格「接其他公司系统 / 让 AI 帮我接」3×2 对称网格；
   - **Layer 3（第二类界面，物理隔离，顶部常驻 `← 返回老板驾驶舱`）**：
     - **视角 A · AI 代配顾问**（默认从「让 AI 帮我接 →」直入，左 64% 对话与方案卡 + 右 36% 已接摘要与撤销栈）：**物理隔离配置会话，严禁读取任何客户群聊/邮件/纪要（切断 Indirect Prompt Injection 提权路径）**；仅吐结构化「待确认配置方案卡」，须人类单次点击 `[确认生效]`；聊天框前置真 `detectPlaintextSecret()` 本地拦截零字节发模型；生效即展示「首次试拉前 3 条真数验货」；支持「一键撤销回滚」；内置「无接口外包 ERP 一键生成发给 IT/财务/软件商的一页只读接入清单」与周五导出过渡兜底；
     - **视角 B · 高级控制台（IT / 安全审计 4 舱）**：① 企业系统与 MCP（自定义 `streamable-http`/`stdio` `probe()`、导入 Codex/Claude Code、添加密钥拦截 + 7 大官方连接器明确标出 **Tier 1 Hosted MCP OAuth 轨** vs **Tier 2 CLI 只读适配轨**）；② 7 行 L0 字段与 10,000× 单位映射；③ 实体别名与跨源冲突仲裁；④ 真 `guard-policy.ts` 逐工具防火墙 + 6 项红队自测（区分真引擎拦截与策略演练）+ JSON/YAML 预览导出。

### Layer B（按户独立授权门 — 绝不随 Layer A 自动实施）

- **Tier 1 首家真实试点联调**：腾讯文档（Hosted MCP OAuth）+ 1 个企业真实只读 CRM/财务 MCP 的按户账号授权与端到端验数；
- 改动 `packages/dsh-deals-butler/presets/deals.patch.yml`、写入 `$DSH_HOME/.credentials.yaml` 或任何已有/共享/全局 DSH profile；
- Tier 2（飞书/企微/钉钉/腾讯会议）受控只读 MCP 包装的真实企业授权联调（绝不开裸 `bash`）；
- 把 `schedule` 定时巡检叠加到非信任远端连接器之上（须先完成显式 Prompt Injection 安全评审门）。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 同步 `docs/design/DATA-CONTRACT.md`（`数据源映射.json`、`实体别名`、双平面标签、L1 30 天/5 段/2 MiB 封顶）、`docs/design/EVIDENCE.md`（远端来源头与非信任证据规则）、`docs/design/ARCHITECTURE.md`（Layer 2/3 隔离与会话级 `guard(exec)`）与 `docs/verification/CONTRACT-TEST-MAP.md` 指纹。 |
| 状态 | 覆盖：纯本地 / 混合实战 / 纯云端 0 CSV、冷启动双路径零演示泄漏、连接器 5 态（未安装/未授权/授权中/已连接/过期）、离线缓存模式、单源超时隔离、单位错配阻断、AI 方案卡确认/撤销回滚、冲突待核对与撤销后计数回落。 |
| 边界 | `万元` vs `元` 10,000× 错配红警、缺列保「待核实」、`toolCatalogHash` 单字符变动即暂停、+20 新写动词变体与 camelCase 拆分、`maxInstructionBytes: 0`、明文密钥零回显（含聊天框本地直拦）、L1 2 MiB / 5 段 / 30 天硬封顶。 |
| 多出口 | 驾驶舱数字、映射干跑、跨源冲突对比与撤销前/后计数共享唯一快照与 `quote-core.ts` / `overview.ts` / `health.ts` 引擎；`guard-policy.ts` 是防火墙判定唯一 owner（严禁客户端自造影子拦截正则）。 |
| 信任边界 | 核心安全项：① `preset-deals` 零裸 `bash` 且无配置写工具；② AI 代配顾问物理隔离不读群聊/邮件/纪要（防 Indirect Prompt Injection 提权）；③ 方案卡必须人类单次 `[确认生效]`；④ 聊天框前置 `detectPlaintextSecret()`；⑤ 会话级 `sessionConnectorScope` 防跨会话越权；⑥ `toolCatalogHash` 防 Rug-Pull、`maxInstructionBytes: 0` 防 32KB 注入；⑦ Layer B 独立授权门。 |
| 漂移 | `probes/overlay-dump-smoke.ts` 校验新生成的 `@deepseek-ai/dsh-mcp-manager/server` YAML；老板层 21 项黑话 E2E 硬断言防术语回流；更新 `VERIFICATION.md` 与对应 Note，诚实区分 Layer A 已验与 Layer B 未验。 |

## 验收标准

| 行为 | 类别 | 输入 / 互补态 | 通过 / 失败信号 | 证据归属 | 未证明项 |
|---|---|---|---|---|---|
| 1. `guard-policy.ts` 加固与 `dsh-mcp-manager/server` YAML 真校验 | Deterministic / Orchestration | +20 写动词、混合 `load_tools`、32KB instructions、`toolCatalogHash` 漂移、明文 `sk-`/`xoxb-`、会话级 A 允许/B 禁止 | 写工具/混合批次/漂移工具 100% fail-closed；`maxInstructionBytes: 0` 生效；YAML 经真 `dsh --dump-config` 退 `0`；会话 B 调会话 A 源被拦且全局工具 Schema 前缀未变（零 KV-Cache 击穿） | `tests/tools/`（扩展 `mcp-readonly-guard.tooling.test.ts` 等）+ `probes/overlay-dump-smoke.ts` | 真实第三方远端恶意 MCP 服务实网攻击 |
| 2. 混合账本映射、单位防错、实体别名与跨源冲突仲裁 | Deterministic | 异构中文表头（`万元` 误选 `元`、缺 `已见预算口`）、多别名（0/1/多命中）、CRM 与本地金额冲突、L1 超 5 段/超 2 MiB | 10,000× 错配红警阻断保存；缺列保「待核实」；别名多命中不瞎猜；冲突并列展示不覆盖不求平均；确认后 100% 代码确定性运行；双平面标签区分清楚 | `tests/engine/` 新增 `connector-mapping.contract.test.ts` + 扩展 `l1.test.ts` | 真实试点公司脏表全集 |
| 3. Issue 01 五条接缝纯增量挂载与零黑话门禁 | Orchestration / Deterministic | 正常混合态、纯云端 0 CSV、授权过期态、离线缓存模式、冷启动空态 | 不删除/不重写 Issue 01 的 `⊕ 新议题 ｜ ⚡`、`... 更多` 与 `deals-sandbox`；离线态保留云端源并灰化标缓存时间戳；Layer 1 & Layer 2 扫描 21 项禁词 0 命中；过期卡可一键补查 | `tests/client/` + 扩展 `probes/v2-page-e2e.ts`（含 21 禁词硬断言） | 真人老板可理解性测试 |
| 4. Layer 2（3×2 网格）与 Layer 3 双视角配置舱（AI 代配 + 撤销 + 清单） | Orchestration / Deterministic | AI 聊天输入明文 `sk-live-...`、确认方案卡 + 试拉 3 条真数 + 一键撤销、生成外包一页只读清单、IT 4 舱 6 项红队自测 | 明文密钥本地拦截零字节发模型；方案卡未点确认前不改状态、点后验数、点撤销计数精准回滚；AI 会话无法访问群聊/邮件工具；6 项红队全拦且 `← 返回老板驾驶舱` 畅通 | `tests/client/` + `tests/tools/` + `probes/v2-page-e2e.ts` | 真实远端 LLM 驱动 AI 代配顾问的多轮鲁棒性 |
| 5. SWR 离线韧性与 Layer B 诚实边界 | Orchestration | 单源超时/断网、冷启动无本地 CSV、检查权限边界 | 断网下仍可秒开缓存数字与原文；单源超时不拖死整屏；`presets/deals.patch.yml` 零改动；Layer B 各项（真实 OAuth 凭据、改 preset、远端 `schedule`）均未越界执行并列明 `unverified` | `tests/client/` + `tests/host/` + `git diff presets/deals.patch.yml` | 真实腾讯文档/CRM MCP 联调与远端 `schedule` Prompt Injection 评审 |
| 6. 门禁通过 | Orchestration | 全量验证 | `pnpm check`、`pnpm probe:overlay`、`pnpm probe:harness`、`pnpm probe:page` 全退 `0` | 命令退出码与 `json issue-evidence` | 人类老板业务验收 |

## 落地记录

**开工：** 2026-12-21；**完成：** 2026-12-21。按先红后绿完成 Layer A 全部实现与三轮独立对抗复核修复：
- **DSH `0.3.0-rc.4` 运行态核验关键修正：** ① 实测 `@deepseek-ai/dsh-mcp-client` schema 强制 `maxInstructionBytes: z.number().step(1).min(1)`（拒绝 `0`），而宿主将非空 `serverInfo.instructions` 包装为 ``### MCP server: <name>\n\n<text>``，因此取 `maxInstructionBytes: 1` 既过真实 schema 又拦截全部非空指令；② 实测 `dsh-mcp-manager/server` 未暴露 `maxInstructionBytes`（保留 32 KiB 默认），故将 `generateCordisOverlayYaml()` 与 `tools/export-overlay.ts` 默认改为 `@deepseek-ai/dsh-mcp-client`（`manager-server` 作为带 `# WARNING:` 告警的可选项）；③ 实测 `ctx.tools.guard(exec)` 收到的是 `exec.definition`（而非 `exec.tool`），已在 `tooling.ts` 中对齐真实契约并在配置舱统一使用公开限定名 `mcp__<server>__<tool>`。
- **红灯证据（含三轮对抗修复回归）：** 依次在 `tests/tools/mcp-readonly-guard.tooling.test.ts`、`tests/tools/dual-guard-and-overlay-cli.tooling.test.ts`、`tests/engine/connector-mapping.contract.test.ts`、`tests/host/host-route.test.ts` 与 `tests/client/connector-intake-and-config-bay.client.test.ts` 先复现失败（缺 `liveToolHash` 放行、显式 `金额（元）` 误报、AI 黑名单漏放 `mcp__crm__query_deals`、CJK/全角/`github_pat_` 密钥漏拦、`enforceL1FetchCaps` 对非法/未来日期与 `NaN` 字节 fail-open、`resolveGuardPolicyRoot` 目录/相对 `dataDir` 越界、EN Layer 2 汉字 glyph 与 `guideSandboxDesc` 漏 `BigInt`、非对象策略 JSON 误标 `hasGuardPolicy`、空快照伪造冲突等），全部最小修复转绿。
- **实机视觉与 E2E：** 在隔离 DSH `0.3.0-rc.4` + headless Chrome 中截取并目视核验 `15-layer2-common-intake.png`、`16-layer3-ai-concierge.png`、`17-layer3-it-firewall.png`，`probes/v2-page-e2e.ts` 永久断言 Layer 1/2 21 项禁词、AI 密钥拦截、方案卡干跑与撤销、IT 4 舱、离线禁点 `+` 菜单、初始聚焦/Tab 焦点环/Escape 归还至左下护照触发器及共享 profile 零污染。

审查：通过 — 独立非实现者三轮对抗审计（首轮 2 P0 + 6 P1 + 6 P2、二轮 0 P0 + 1 P1 + 4 P2 全部先红后绿修复，终审 `PASS (0 P0 / 0 P1 / 0 P2)`）

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "packages/dsh-deals-butler/src/engine/connector-mapping.ts",
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/connector-intake-view.ts",
    "packages/dsh-deals-butler/src/client/config-bay-view.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "tools/export-overlay.ts",
    "probes/overlay-dump-smoke.ts",
    "probes/v2-page-e2e.ts",
    "tests/tools/mcp-readonly-guard.tooling.test.ts",
    "tests/tools/dual-guard-and-overlay-cli.tooling.test.ts",
    "tests/engine/connector-mapping.contract.test.ts",
    "tests/host/host-route.test.ts",
    "tests/client/client-module.test.ts",
    "tests/client/connector-intake-and-config-bay.client.test.ts",
    "docs/design/DATA-CONTRACT.md",
    "docs/design/EVIDENCE.md",
    "docs/design/ARCHITECTURE.md",
    "docs/operations/OPERATIONS.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "notes/implemented/architecture/2026-12-21-connector-intake-hybrid-ledger-and-config-bay.md"
  ],
  "criteria": [
    { "criterion": "1. guard-policy.ts 加固与 overlay YAML 真校验", "result": "pass", "evidence": "tests/tools/mcp-readonly-guard.tooling.test.ts (+20 verbs, add, compact, CJK/github_pat_ secret, fail-closed toolCatalogHashes w/ exec.definition, default-deny sessionConnectorScopes, symlink confinement, AI_CONFIG_CONCIERGE_ALLOWLIST); tests/tools/dual-guard-and-overlay-cli.tooling.test.ts & probes/overlay-dump-smoke.ts (default dsh-mcp-client maxInstructionBytes: 1 + opt-in manager-server warning)" },
    { "criterion": "2. 混合账本映射、单位防错、实体别名与跨源冲突仲裁", "result": "pass", "evidence": "tests/engine/connector-mapping.contract.test.ts (10,000x guard, explicit header precedence, foreign currency exclusion, parseMappingJson validation, single-match alias, non-overwriting conflict arbitration, SWR/offline, fail-closed L1 30d/5-seg/2 MiB caps); tests/host/host-route.test.ts (hybridSources)" },
    { "criterion": "3. Issue 01 五条接缝纯增量挂载与零黑话门禁", "result": "pass", "evidence": "tests/client/client-module.test.ts (31 slots, single panellist); tests/client/connector-intake-and-config-bay.client.test.ts (21-term zero-jargon Layer 1/2 + EN zero-CJK Layer 2 + 507/507 key parity + zero fake conflict); probes/v2-page-e2e.ts (Layer 1/2 21-term gate, offline disabled + menu)" },
    { "criterion": "4. Layer 2（3×2 网格）与 Layer 3 双视角配置舱（AI 代配 + 撤销 + 清单）", "result": "pass", "evidence": "tests/client/connector-intake-and-config-bay.client.test.ts (secret block zero-byte, confirm/3-row dry-run/undo, vendor brief, IT 4 tabs, duplicate serverName); probes/v2-page-e2e.ts (AI secret block, 3-row dry-run, undo, IT 4 tabs, initial focus, Tab wrap, Escape focus return)" },
    { "criterion": "5. SWR 离线韧性与 Layer B 诚实边界", "result": "pass", "evidence": "tests/engine/connector-mapping.contract.test.ts (SWR & offline cache isolation); git diff presets/deals.patch.yml cordis.patch.yml empty; Layer B explicitly listed in unverified" },
    { "criterion": "6. 门禁通过", "result": "pass", "evidence": "pnpm check (309/309, verify, gate-negative 16), pnpm probe:overlay, pnpm probe:harness, pnpm probe:page, pnpm probe:page:states, pnpm probe:v2, pnpm notes:verify, pnpm backlog:verify all exit 0" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm probe:overlay", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "pnpm probe:page", "exit": 0 },
    { "command": "pnpm probe:page:states", "exit": 0 },
    { "command": "pnpm probe:v2", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 },
    { "command": "pnpm backlog:verify", "exit": 0 }
  ],
  "unverified": [
    "Layer B：真实企业 OAuth 凭据联调（腾讯文档 Hosted MCP OAuth + 1 个只读 CRM/财务 MCP）",
    "Layer B：修改 packages/dsh-deals-butler/presets/deals.patch.yml 或写入已有/共享/全局 DSH profile",
    "Layer B：Tier 2（飞书/企微/钉钉/腾讯会议）受控只读包装的企业实号授权联调",
    "Layer B：在非信任远端源上叠加 schedule 定时巡检（须先过 Prompt Injection 评审）",
    "真实远端 LLM 驱动的隔离版 AI 代配顾问多轮会话鲁棒性",
    "scan.ts / health.ts 接入真实远端 aliases / caps 调用",
    "真人老板可理解性与视觉/品味最终签收"
  ]
}
```

## 反例走查

- **执行者：** 独立只读非实现者 `Issue 02 Adversarial Verifier`（`4f66fe42-250d-40cc-a04e-db2a6fe3de13`）、`Issue 02 Adversarial Re-Verifier`（`788ac2f9-e6ff-4a20-9933-32f9f0982057`）与 `Issue 02 Final Adversarial Verifier`（`a61da429-fea0-4847-b8de-98c9e12ac8d5`）
- **命令 / 核查面：** 逐行审查全部 Issue 02 Layer A 改动文件、`tests/` 与 `probes/`，对照安装版 `@deepseek-ai/dsh@0.3.0-rc.4`（`dsh-mcp-client`、`dsh-mcp-manager`、`dsh-tools`、`dsh-agent`、`dsh-client-ui-theme/src/styles/design-platform.css`）实码运行隔离临时 Node 复现探针与 WCAG 精确对比度计算，核验 `presets/deals.patch.yml` 与 `cordis.patch.yml` diff 为空
- **结果：** 终审 `PASS (0 P0 / 0 P1 / 0 P2)`；全部 P0/P1/P2 与随附加固项均已先红后绿修复并通过 `pnpm check` 与 5 项实机探针
- **发现与处置：** 首轮 2 P0 + 6 P1 + 6 P2（`exec.definition` + 限定名哈希、默认 `mcp-client` `maxInstructionBytes: 1` + `manager-server` 告警、CJK/全角密钥检测、闭集 `AI_CONFIG_CONCIERGE_ALLOWLIST`、fail-closed `enforceL1FetchCaps`、热策略文件符号链接约束、默认拒绝 `sessionConnectorScopes`、消除空快照伪造冲突与 `heroMeta`、扩展写动词、`parseMappingJson` 校验与外币排除、WCAG 对比度、精确正负分格式化、`en.dockReadonlyPromiseBody` 去 `CRM`、焦点环与 `hybridSources` 测试）；二轮 0 P0 + 1 P1 + 4 P2（`resolveGuardPolicyRoot` 目录符号链接与相对 `dataDir` 越界、浅色 WCAG ≥ 5.02:1、`en.guideSandboxDesc` 去 `BigInt`、`wasOpenRef` 焦点锁存 + 初始聚焦 + 离线禁点 E2E、移除 `pre` 前缀与扩展紧凑后缀 + `github_pat_`/`maxDays:NaN`/`新加坡元`/重复 `serverName`/非对象策略 JSON）；三轮全部复验通过
- **未覆盖：** Layer B 全部真实企业授权/凭据/远端 MCP/远端 `schedule` 事项、真实远端 LLM 多轮 AI 代配、以及 `.dbt-bay-alert.is-danger` 浅色微调（3.82:1，深色 4.96:1）与 `common-intake -> config-bay -> Escape` 跨层 E2E 步骤（当前由代码锁存审计覆盖）

## 关闭条件

Issue 01 已收口、Layer A 全部 6 项验收标准通过（含先红后绿证据）、`pnpm check` / `pnpm probe:overlay` / `pnpm probe:harness` / `pnpm probe:page` / `pnpm probe:page:states` / `pnpm probe:v2` / `pnpm notes:verify` / `pnpm backlog:verify` 退出 `0`、独立非实现者完成三轮反例走查且终审 `PASS (0 P0 / 0 P1 / 0 P2)`、`审查：` 行与 `json issue-evidence` 齐备、Layer B 授权门诚实列在 `unverified` 中、相关 `docs/` 与 Note 更新完毕并同步归档。
