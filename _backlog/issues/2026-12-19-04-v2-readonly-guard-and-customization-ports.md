---
status: 推敲中
opened: 2026-12-19
---

# V2-04：外部工具默认拒绝只读守卫、定制口子与不完美现实态

> 立卡：2026-12-19 ｜ 状态：推敲中 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：否

去向：implemented — `packages/dsh-deals-butler/src/tools/tooling.ts`、`packages/dsh-deals-butler/src/client/`、`docs/design/ARCHITECTURE.md`、`docs/operations/OPERATIONS.md` 与 `notes/implemented/architecture/`（外部连接器默认拒绝只读守卫与定制扩展边界 Note）

**问题与期望结果：** 面向未来下游持续定制与 L1/L2 真实企业接入，现行代码存在两处结构缺口：（1）**安全硬缺口**——[tooling.ts](../../packages/dsh-deals-butler/src/tools/tooling.ts) 中的 `createReadBoundaryGuard(ctx)` 目前仅拒绝 `MUTATING_TOOLS = Set(['write', 'edit', 'apply_patch'])`，对任何未来挂载的 `mcp__*` 或未知外部工具均直接 `return undefined`（默认放行）；（2）**定制与现实透明度缺口**——缺少不碰外网/不泄露密钥的规则定制、DSH overlay 配置导出、模型提供商配置草稿与不完美现实态（邮件滞后穿透、业财双口径差异、跳过不归零）工作台。期望严格分两层交付：先完成零外网的 **Layer A**（安全加固 + 定制口子 + 不完美现实态 UI），将 **Layer B**（真实企业连接器安装/凭证、改 `presets/deals.patch.yml`、真实 `schedule` 创建）保持为独立按户授权门。
**当前情况：** 执行顺序 `04 / 04`（见 [V2 总计划](2026-12-19-00-v2-boss-harness-plan.md)）。Layer A 定制模型与守卫逻辑已在 [prototype-v2/extensibility.ts](../research/boss-first-minute/prototype-v2/extensibility.ts) 验证，且其生成的 DSH 0.3.0-rc.4 patch YAML 已通过真实 `dsh --profile web --patch <tmp> --dump-config` 只读校验；但 `packages/dsh-deals-butler/` 现行守卫仍存在默认放行 `mcp__*` 的缺口。完整 UI 穿透依赖 `02`+`03`（注：Layer A 中的 `createReadBoundaryGuard` 守卫加固无 UI 依赖，若用户批准可在 `01` 后独立前置）。
**未决问题：** 依赖 [V2 总计划](2026-12-19-00-v2-boss-harness-plan.md) 决定点 4 确认 Layer A / Layer B 切分；Layer B 每一项均需用户后续单独授权与安全评审。
**下一步：** 等待 `00` 获批后翻 `待落地`，先为 `createReadBoundaryGuard` 写红灯否定用例（证明当前对 `mcp__*` 默认放行），再实施 Layer A 并跑真实只读 `dsh --dump-config` 校验。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [L1 本地只读导出](../../notes/implemented/architecture/2026-12-17-l1-local-export-evidence.md)：明文规定接入真实邮箱/飞书连接器或扩大 L1 范围前必须完成工具面、保留期/撤回与 prompt-injection 评审；本卡 Layer B 严格保留该前置门。
  - [V0.1 只读](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：绝不提供写/发/删/审批工具，不写回业务系统，不自动创建 `schedule`。
  - [隔离验证与 profile 操作授权](../../notes/implemented/process/2026-12-17-harness-authorization-boundary.md)：安装 `@deepseek-ai/dsh-feishu` / `@deepseek-ai/dsh-dingtalk` 到已有或共享 profile、修改 `presets/deals.patch.yml`、写入 `$DSH_HOME/.credentials.yaml` 或创建 `schedule` 均不在普通源码授权内。
- **DSH 0.3.0-rc.4 已核实关键事实：**
  - 内置 `llm-deepseek`（默认端点 `https://api.deepseek.com/anthropic`，`reasoningEffort: off | low | high | max`）与 `llm-pi-ai` 必须用**顶层目标行补丁**（`- id: llm-deepseek` / `- id: llm-pi-ai`），不可放入 `- insert:`；
  - `@deepseek-ai/dsh-feishu` / `@deepseek-ai/dsh-dingtalk` 未预装于主发行包内，须以注释输出 `dsh plugin --profile <profile> add <pkg>` 安装命令，避免导出无效 YAML。

### 执行输入与研究定位（防上下文丢失）

| 类别 | 链接与定位 |
|---|---|
| 研究与蓝图 | [蓝图 §二 中国中小 To B 真实接入架构](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#二中国中小-to-b-企业真实数据现实与四层只读接入架构) · [§3.3 4 个标准扩展口子](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#33-面向下游定制的-4-个标准扩展口子customization-seams) · [§四 第五轮/第六轮真实 DSH CLI 加固](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#第六轮反复推敲与真实-dsh-030-rc4-cli-核验加固) · [§附 一手外部参考来源](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#附关键一手外部参考来源精炼自早期研究稿) |
| 原型参考与避坑 | [prototype-v2/extensibility.ts](../research/boss-first-minute/prototype-v2/extensibility.ts)（`evaluateReadOnlyGuard`、`computeLiveOverviewFigures`、`buildExportedRulesJson`、`buildCordisOverlayYaml`、`validateLlmDraft`） · [prototype-v2/check/diff-engine.ts](../research/boss-first-minute/prototype-v2/check/diff-engine.ts)（测试 #6 规则回环与守卫、#7 真实 `dsh --dump-config` 校验） · [prototype-v2/check/red-team-e2e.ts](../research/boss-first-minute/prototype-v2/check/red-team-e2e.ts)（第 6、8 段） · [避坑表](../research/boss-first-minute/prototype-v2/README.md#迁入正式插件对照与避坑表0104-执行必读)（**禁照搬**：本地正则自由追问模拟器 `routeFreeformQuery` 仅作离线原型演示，不迁入正式插件） |
| 视觉目标截图（5 张） | [v2-imperfect-brief.png](../research/boss-first-minute/prototype-v2/screenshots/v2-imperfect-brief.png) · [v2-imperfect-sources.png](../research/boss-first-minute/prototype-v2/screenshots/v2-imperfect-sources.png) · [v2-connectors-studio.png](../research/boss-first-minute/prototype-v2/screenshots/v2-connectors-studio.png) · [v2-rules-export.png](../research/boss-first-minute/prototype-v2/screenshots/v2-rules-export.png) · [v2-session-freeform-sim.png](../research/boss-first-minute/prototype-v2/screenshots/v2-session-freeform-sim.png) |
| 仓内既有源码、测试与探针 | [src/tools/tooling.ts](../../packages/dsh-deals-butler/src/tools/tooling.ts)（`createReadBoundaryGuard`） · [presets/deals.patch.yml](../../packages/dsh-deals-butler/presets/deals.patch.yml)（preset 内置工具清单） · [src/engine/rules.ts](../../packages/dsh-deals-butler/src/engine/rules.ts)（`mergeRules`/`DEFAULT_RULES`） · [src/engine/overview.ts](../../packages/dsh-deals-butler/src/engine/overview.ts) · [tests/tools/read-boundary.tooling.test.ts](../../tests/tools/read-boundary.tooling.test.ts) · [tests/tools/tooling.test.ts](../../tests/tools/tooling.test.ts) · [probes/harness-smoke.ts](../../probes/harness-smoke.ts) |

## 方案与取舍

### Layer A（零外网、零明文密钥、不改 `presets/*.patch.yml`）

1. **升级 `createReadBoundaryGuard(ctx)` 为默认拒绝只读白名单（硬安全前提）：**
   - 按 DSH 0.3.0-rc.4 实测内置工具名精确放行（开工前对照 [probes/harness-smoke.ts](../../probes/harness-smoke.ts) 运行时枚举二次核对，绝不猜测或误杀）：
     - 工作区受限读取：`read`、`read_image`、`glob`、`grep`（保持现有 `confineToDirectorySync` 工作区校验）；显式拒绝：`write`、`edit`、`apply_patch`；
     - 业务工具：`deals_scan`、`deals_overview`、`deals_health`、`deals_quote`、`deals_snapshot`；
     - `deals` preset 内置工具：`skill`、`ask_user_question`、`schedule_create`、`schedule_list`、`schedule_view`、`schedule_edit`（注：不是 `ask_user` / `schedule`）。
   - **所有外部/MCP 工具（如 `mcp__*` 或未登记工具名）一律实行 Default-Deny：** 既必须命中显式只读白名单配置，又必须通过扩展写动词阻断（`send`/`post`/`create`/`update`/`delete`/`write`/`edit`/`reply`/`forward`/`submit`/`cancel`/`approve`/`trigger`/`exec`/`push`/`sign`/`revoke` 等），未核准工具一律拒绝并返回明确原因 `default-deny`。
2. **`规则.json` 在线定制预览与零告警导出：**
   - 在「数据与接入 → 规则与配置导出」将参数诚实分组为「实时联动引擎（如底线/目标毛利、质保上限、首付红线、垫资警报、高置信阈值 `highConfidenceMinBps` 纯整数重算）」与「导出写入 `规则.json`，需 Host 重扫生效」；
   - `highConfidenceMinBps` 实时重算直接消费 `snapshot.health.opportunities`（`expectedCloseDate`、`stage`、`amountCents`）与 `02` 新增的 `effectiveRules.stageProbabilitiesBps`，必须与 `runOverview()` 精确到分一致（商机行不完整或缺失时诚实降级）；
   - 导出前经真实 `mergeRules()` 校验 **0 告警**，仅提供预览/复制/下载，浏览器绝不直接写盘。
3. **可部署配置生成器（DSH 0.3.0-rc.4 对齐，零明文密钥；测试分层）：**
   - 生成 `company-overlay.cordis.yml`（自定义 MCP 放 `- insert:`、未预装官方连接器输出安装命令注释、LLM provider 输出顶层 `- id:` 目标行补丁并按协议限制 `reasoningEffort`）与 `readonly-guard-policy.json`；
   - 强校验 `serverName`、POSIX `CredentialRef`（`${credential:<ENV>}` / `apiKeyEnv`）、安全 URL 与明文密钥拦截（如 `sk-*`、`ghp_*`、`xoxb-*` 等）——校验失败时阻断导出且**绝不回显被拒密钥**。
   - **测试分层：** keyless `tests/`（随 `pnpm check` 跑，不依赖本机 `dsh` 二进制）覆盖 YAML 结构、`mergeRules()` 零告警回环、default-deny 守卫与明文密钥阻断；真实只读 `dsh --profile web --patch <tmp> --dump-config` 校验归 `probes/`（并入 `probes/harness-smoke.ts` 或接入 `pnpm check:runtime` 的独立探针）。
   - **明确不做：** 不把原型的本地正则自由追问模拟器 `routeFreeformQuery` 迁入正式插件（正式会话由真实 LLM + `deals_*` 工具回答）。
4. **不完美现实态穿透 UI：**
   - 若数据源存在同步滞后（如邮件/导出陈旧），在晨报顶栏、M1/M2 与会话提示中持续穿透滞后天数（如「滞后 N 天 · 近 N 天『未见异常』不可定论」）；
   - 提供业财双口径并列对账槽位（会计应收余额 vs 合同回款现金流绝不混算）；合并单元格、隐藏表等跳过项绝不归零。

### Layer B（独立用户授权门 — 不随 Layer A 自动实施）

- 在目标 profile 安装官方连接器包（`@deepseek-ai/dsh-feishu` / `@deepseek-ai/dsh-dingtalk`）或配置企业邮 IMAP `EXAMINE` / 畅捷通好业财 / 金蝶云星辰只读 MCP；
- 配置真实 `$DSH_HOME/.credentials.yaml` 凭证、修改 `packages/dsh-deals-butler/presets/deals.patch.yml`、完成 L1 远程来源权限/保留期/撤回/prompt-injection 工具面重审；
- 在用户明确要求后创建真实 `schedule` 周节奏任务并实测首两轮投递。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 强化 [ARCHITECTURE.md#四条不可换的边界](../../docs/design/ARCHITECTURE.md#四条不可换的边界) 与 [OPERATIONS.md#隐私权限与边界](../../docs/operations/OPERATIONS.md#隐私权限与边界)；同步 `DATA-CONTRACT.md` 业财口径隔离说明与 `CONTRACT-TEST-MAP.md` 的 `AR-02` / `OP-04` 及指纹。 |
| 状态 | 覆盖：连接器停用/模拟连通/滞后、未知 `mcp__*` 工具默认拒绝、白名单只读放行但含写动词仍拒绝、自定义规则合法/越界告警、明文密钥阻断、不安全 URL 阻断、跳过文件不归零。 |
| 边界 | 含中文非连续发信红线与英文写动词变体、`highConfidenceMinBps` 改变后纯整数重算与 `overview.ts` 精确到分一致、DeepSeek 禁 `medium` / Gemini 禁 `off`、被拒明文密钥零回显。 |
| 多出口 | 规则校验与合并唯一 owner 为 `src/engine/rules.ts`（`mergeRules`）；导出 `company-overlay.cordis.yml` 与真实 `dsh --profile web --patch <tmp> --dump-config` 共享同一套 DSH loader 语义，禁止自造影子 YAML 校验器。 |
| 信任边界 | 核心安全项：`createReadBoundaryGuard` 对 `mcp__*` 及未知外部工具 fail-closed（default-deny）；否定用例覆盖 `mcp__mail__send_email`、`mcp__kingdee__unknown_op`、`mcp__feishu__delete_doc`、`mcp__erp__submit_approval` 与未授权明文密钥 `sk-leak-123`；零外网请求。 |
| 漂移 | 同步 `docs/design/ARCHITECTURE.md`、`docs/operations/OPERATIONS.md`、`docs/verification/VERIFICATION.md`、`docs/verification/CONTRACT-TEST-MAP.md` 与 `notes/implemented/architecture/`；不误写 Layer B 已连通。 |

## 验收标准

1. **默认拒绝守卫闭环（先红后绿）：** 在修改前写红灯测试证明当前 `createReadBoundaryGuard` 放行 `mcp__kingdee__unknown_op` / `mcp__mail__send_email`；修复后 `tests/tools/read-boundary.tooling.test.ts`（及新增 MCP 守卫测试）证明外部未核准工具一律 `default-deny`、含写动词工具一律拦截、仅显式核准只读工具放行，且内置 preset 工具零误杀。
2. **规则导出与 M1 联动到分：** 导出的 `规则.json` 经真实 `mergeRules()` 回环 0 告警；`highConfidenceMinBps` 变更后的高置信/缺口金额与 `runOverview()` 逐分一致；明确区分实时联动与需 Host 重扫字段。
3. **keyless 校验与 DSH CLI 真实只读校验分层（零明文密钥）：** keyless `tests/`（随 `pnpm check` 跑）验证导出 YAML 结构、`sk-leak-123` 等明文密钥零回显阻断、不安全 URL 与非法推理等级阻断；`probes/`（接入 `pnpm check:runtime`，不破坏无 `dsh` 二进制的 keyless `tests/`）把导出的 `company-overlay.cordis.yml` 交给真实只读 `dsh --profile web --patch <tmp> --dump-config` 退出 0 且无告警/跳过。
4. **不完美现实态穿透：** 离线夹具验证滞后天数穿透晨报/M1/M2/会话提醒、业财双口径并列展示不混算、跳过项不归零。
5. **Layer B 边界诚实：** 未触碰 `presets/deals.patch.yml`、未改任何已有/共享/全局 DSH profile、未建真实 `schedule`、未发起任何真实企业 API/IMAP/LLM 调用；这些项目在 `unverified` 与 `Layer B` 明确标注需单独授权。

## 落地记录

尚未开工；待 [V2 总计划](2026-12-19-00-v2-boss-harness-plan.md) 决定点 4 获批后翻 `待落地`（若用户批准守卫加固独立前置，可先行落地验收标准 1），再填写开工日期、红/绿证据、`json issue-evidence` 与 `审查：` 行。

## 反例走查

待收口前由非实现者按六格逃逸面清单填写：日期/执行者、尝试绕过 `createReadBoundaryGuard` 的工具名变体（大写、下划线、未登记 `mcp__*`、只读前缀夹带写操作）、伪造密钥格式与不合法 YAML、滞后/跳过夹具、结果、发现、未覆盖。

## 关闭条件

Layer A 全部验收标准通过，`pnpm check` 与对应探针退出 0，真实只读 `dsh --dump-config` 校验通过，文档/Agent Note/合同指纹同步，非实现者反例走查与审查完成（Layer B 如尚未授权则保留在后续独立卡片/未验证边界），`去向` 换为 live Markdown 链接并与归档同变更。
