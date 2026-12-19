---
status: 已结
opened: 2026-12-19
---

# V2-04：外部工具默认拒绝只读守卫、定制口子与不完美现实态

> 立卡：2026-12-19 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [guard-policy.ts](../../../packages/dsh-deals-butler/src/engine/guard-policy.ts)、[tooling.ts](../../../packages/dsh-deals-butler/src/tools/tooling.ts)、[customization-view.ts](../../../packages/dsh-deals-butler/src/client/customization-view.ts)、[overlay-dump-smoke.ts](../../../probes/overlay-dump-smoke.ts) 与 [默认拒绝守卫与定制端口 Note](../../../notes/implemented/architecture/2026-12-19-default-deny-mcp-guard-and-customization.md)

**问题与期望结果：** 面向未来下游持续定制与 L1/L2 真实企业接入，现行代码存在两处结构缺口：（1）**安全硬缺口**——[tooling.ts](../../../packages/dsh-deals-butler/src/tools/tooling.ts) 中的 `createReadBoundaryGuard(ctx)` 目前仅拒绝 `MUTATING_TOOLS = Set(['write', 'edit', 'apply_patch'])`，对任何未来挂载的 `mcp__*` 或未知外部工具均直接 `return undefined`（默认放行）；（2）**定制与现实透明度缺口**——缺少不碰外网/不泄露密钥的规则定制、DSH overlay 配置导出、模型提供商配置草稿与不完美现实态（邮件滞后穿透、业财双口径差异、跳过不归零）工作台。期望严格分两层交付：先完成零外网的 **Layer A**（安全加固 + 定制口子 + 不完美现实态 UI），将 **Layer B**（真实企业连接器安装/凭证、改 `presets/deals.patch.yml`、真实 `schedule` 创建）保持为独立按户授权门。
**当前情况：** 执行顺序 `04 / 04`（见 [V2 总计划](2026-12-19-00-v2-boss-harness-plan.md)）。Layer A 定制模型与守卫逻辑已在 [prototype-v2/extensibility.ts](../research/boss-first-minute/prototype-v2/extensibility.ts) 验证，且其生成的 DSH 0.3.0-rc.4 patch YAML 已通过真实 `dsh --profile web --patch <tmp> --dump-config` 只读校验；但 `packages/dsh-deals-butler/` 现行守卫仍存在默认放行 `mcp__*` 的缺口。完整 UI 穿透依赖 `02`+`03`（注：Layer A 中的 `createReadBoundaryGuard` 守卫加固无 UI 依赖，若用户批准可在 `01` 后独立前置）。
**未决问题：** Layer A 已于 2026-12-19 获批（含 `mcp__<server>__load_tools` 参数感知、`mcp-resources` server 校验、可选 `原始资料/L1/来源状态.json` 与 `财务/应收对账.csv` 真实文件驱动的不完美现实态、以及 `数据与接入` 内的规则与 overlay 导出；不迁入 `routeFreeformQuery` 假 LLM 模拟器）；Layer B 每项继续保持按户独立授权门。
**下一步：** 待 `03` 完成后先写红灯否定用例 `tests/tools/mcp-readonly-guard.tooling.test.ts` 与 `tests/engine/customization-ports.contract.test.ts`，再实现 Layer A 并跑真实只读 `dsh --dump-config` 与 `imperfect-reality` 页面探针。

## 已知与未决

- **历史 Agent Note 与否决边界核对：**
  - [L1 本地只读导出](../../../notes/implemented/architecture/2026-12-17-l1-local-export-evidence.md)：明文规定接入真实邮箱/飞书连接器或扩大 L1 范围前必须完成工具面、保留期/撤回与 prompt-injection 评审；本卡 Layer B 严格保留该前置门。
  - [V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)：绝不提供写/发/删/审批工具，不写回业务系统，不自动创建 `schedule`。
  - [隔离验证与 profile 操作授权](../../../notes/implemented/process/2026-12-17-harness-authorization-boundary.md)：安装 `@deepseek-ai/dsh-feishu` / `@deepseek-ai/dsh-dingtalk` 到已有或共享 profile、修改 `presets/deals.patch.yml`、写入 `$DSH_HOME/.credentials.yaml` 或创建 `schedule` 均不在普通源码授权内。
- **DSH 0.3.0-rc.4 已核实关键事实：**
  - 内置 `llm-deepseek`（默认端点 `https://api.deepseek.com/anthropic`，`reasoningEffort: off | low | high | max`）与 `llm-pi-ai` 必须用**顶层目标行补丁**（`- id: llm-deepseek` / `- id: llm-pi-ai`），不可放入 `- insert:`；
  - `@deepseek-ai/dsh-feishu` / `@deepseek-ai/dsh-dingtalk` 未预装于主发行包内，须以注释输出 `dsh plugin --profile <profile> add <pkg>` 安装命令，避免导出无效 YAML。

### 执行输入与研究定位（防上下文丢失）

| 类别 | 链接与定位 |
|---|---|
| 研究与蓝图 | [蓝图 §二 中国中小 To B 真实接入架构](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#二中国中小-to-b-企业真实数据现实与四层只读接入架构) · [§3.3 4 个标准扩展口子](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#33-面向下游定制的-4-个标准扩展口子customization-seams) · [§四 第五轮/第六轮真实 DSH CLI 加固](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#第六轮反复推敲与真实-dsh-030-rc4-cli-核验加固) · [§附 一手外部参考来源](../research/boss-first-minute/2026-12-19-independent-audit-and-v2-blueprint.md#附关键一手外部参考来源精炼自早期研究稿) |
| 原型参考与避坑 | [prototype-v2/extensibility.ts](../research/boss-first-minute/prototype-v2/extensibility.ts)（`evaluateReadOnlyGuard`、`computeLiveOverviewFigures`、`buildExportedRulesJson`、`buildCordisOverlayYaml`、`validateLlmDraft`） · [prototype-v2/check/diff-engine.ts](../research/boss-first-minute/prototype-v2/check/diff-engine.ts)（测试 #6 规则回环与守卫、#7 真实 `dsh --dump-config` 校验） · [prototype-v2/check/red-team-e2e.ts](../research/boss-first-minute/prototype-v2/check/red-team-e2e.ts)（第 6、8 段） · [避坑表](../research/boss-first-minute/prototype-v2/README.md#迁入正式插件对照与避坑表0104-执行必读)（**禁照搬**：本地正则自由追问模拟器 `routeFreeformQuery` 仅作离线原型演示，不迁入正式插件） |
| 视觉目标截图（5 张） | [v2-imperfect-brief.png](../research/boss-first-minute/prototype-v2/screenshots/v2-imperfect-brief.png) · [v2-imperfect-sources.png](../research/boss-first-minute/prototype-v2/screenshots/v2-imperfect-sources.png) · [v2-connectors-studio.png](../research/boss-first-minute/prototype-v2/screenshots/v2-connectors-studio.png) · [v2-rules-export.png](../research/boss-first-minute/prototype-v2/screenshots/v2-rules-export.png) · [v2-session-freeform-sim.png](../research/boss-first-minute/prototype-v2/screenshots/v2-session-freeform-sim.png) |
| 仓内既有源码、测试与探针 | [src/tools/tooling.ts](../../../packages/dsh-deals-butler/src/tools/tooling.ts)（`createReadBoundaryGuard`） · [presets/deals.patch.yml](../../../packages/dsh-deals-butler/presets/deals.patch.yml)（preset 内置工具清单） · [src/engine/rules.ts](../../../packages/dsh-deals-butler/src/engine/rules.ts)（`mergeRules`/`DEFAULT_RULES`） · [src/engine/overview.ts](../../../packages/dsh-deals-butler/src/engine/overview.ts) · [tests/tools/read-boundary.tooling.test.ts](../../../tests/tools/read-boundary.tooling.test.ts) · [tests/tools/tooling.test.ts](../../../tests/tools/tooling.test.ts) · [probes/harness-smoke.ts](../../../probes/harness-smoke.ts) |

## 方案与取舍

### Layer A（零外网、零明文密钥、不改 `presets/*.patch.yml`）

1. **升级 `createReadBoundaryGuard(ctx)` 为默认拒绝只读白名单（硬安全前提）：**
   - 按 DSH 0.3.0-rc.4 实测内置工具名精确放行（开工前对照 [probes/harness-smoke.ts](../../../probes/harness-smoke.ts) 运行时枚举二次核对，绝不猜测或误杀）：
     - 工作区受限读取：`read`、`read_image`、`glob`、`grep`（保持现有 `confineToDirectorySync` 工作区校验）；显式拒绝：`write`、`edit`、`apply_patch`；
     - 业务工具：`deals_scan`、`deals_overview`、`deals_health`、`deals_quote`、`deals_snapshot`；
     - `deals` preset 内置工具：`skill`、`ask_user_question`、`schedule_create`、`schedule_list`、`schedule_view`、`schedule_edit`（注：不是 `ask_user` / `schedule`）。
   - **所有外部/MCP 工具（如 `mcp__*` 或未登记工具名）一律实行 Default-Deny：** 既必须命中显式只读白名单策略（从 `config.readonlyGuardPolicy` 或数据目录可选 `readonly-guard-policy.json` 读取，缺省为空白名单），又必须通过扩展写动词阻断（`send`/`post`/`create`/`update`/`delete`/`write`/`edit`/`reply`/`forward`/`submit`/`cancel`/`approve`/`trigger`/`exec`/`push`/`sign`/`revoke` 等）；对于 `on-demand` MCP 的 **`mcp__<server>__load_tools`**，仅放行已核准 server 且严格校验 `arguments.names` 全部位于白名单只读工具内；对于宿主根级继承的 `mcp-resources`（`list_mcp_resources`/`list_mcp_resource_templates`/`read_mcp_resource`），仅放行已核准 server。注明：`ctx.tools.guard()` 是执行期单调拦截（非隐藏模型 schema）。
2. **`规则.json` 在线定制预览与零告警导出：**
   - 在「数据与接入 → 规则与配置导出」将参数诚实分组为「实时联动引擎（如底线/目标毛利、质保上限、首付红线、垫资警报、高置信阈值 `highConfidenceMinBps` 纯整数重算）」与「导出写入 `规则.json`，需 Host 重扫生效」；
   - `highConfidenceMinBps` 实时重算直接消费 `snapshot.health.opportunities`（`expectedCloseDate`、`stage`、`amountCents`）与 `02` 新增的 `effectiveRules.stageProbabilitiesBps`，必须与 `runOverview()` 精确到分一致（商机行不完整或缺失时诚实降级）；
   - 导出前经真实 `mergeRules()` 校验 **0 告警**，仅提供预览/复制/下载，浏览器绝不直接写盘。
3. **可部署配置生成器（DSH 0.3.0-rc.4 对齐，零明文密钥；测试分层）：**
   - 生成 `company-overlay.cordis.yml`（自定义 MCP 放 `- insert:`、未预装官方连接器输出安装命令注释、LLM provider 输出顶层 `- id:` 目标行补丁并按协议限制 `reasoningEffort`）与 `readonly-guard-policy.json`；
   - 强校验 `serverName`、POSIX `CredentialRef`（`${credential:<ENV>}` / `apiKeyEnv`）、安全 URL 与明文密钥拦截（如 `sk-*`、`ghp_*`、`xoxb-*` 等）——校验失败时阻断导出且**绝不回显被拒密钥**。
   - **测试分层：** keyless `tests/`（随 `pnpm check` 跑，不依赖本机 `dsh` 二进制）覆盖 YAML 结构、`mergeRules()` 零告警回环、default-deny 守卫与明文密钥阻断；真实只读 `dsh --profile web --patch <tmp> --dump-config` 校验归 `probes/`（并入 `probes/harness-smoke.ts` 或接入 `pnpm check:runtime` 的独立探针）。
   - **明确不做：** 不把原型的本地正则自由追问模拟器 `routeFreeformQuery` 迁入正式插件（正式会话由真实 LLM + `deals_*` 工具回答）。
4. **不完美现实态真实文件契约与穿透 UI（绝不在前端放假开关）：**
   - 支持可选元数据 `原始资料/L1/来源状态.json`（`{ source, lastSyncAt, lastCoveredDate }`）及 L1 最新文档日期与 `asOf` 对比推导 `snapshot.freshness`，存在滞后时在晨报顶栏、M1/M2 与会话草稿中持续穿透滞后天数（如「滞后 N 天 · 近 N 天『未见异常』不可定论」）；
   - 支持可选对账表 `财务/应收对账.csv`（及同名 `.xlsx`；必需列：`期间`、`来源系统`、`会计应收余额`，可选列：`备注`），存在时写入 `overview.collections.reconciliation` 并列展示会计应收 vs 合同回款现金流（绝不混入 `gapCents`/`outstandingCents`），不存在时静默无告警；合并单元格、隐藏表等跳过项绝不归零。

### Layer B（独立用户授权门 — 不随 Layer A 自动实施）

- 在目标 profile 安装官方连接器包（`@deepseek-ai/dsh-feishu` / `@deepseek-ai/dsh-dingtalk`）或配置企业邮 IMAP `EXAMINE` / 畅捷通好业财 / 金蝶云星辰只读 MCP；
- 配置真实 `$DSH_HOME/.credentials.yaml` 凭证、修改 `packages/dsh-deals-butler/presets/deals.patch.yml`、完成 L1 远程来源权限/保留期/撤回/prompt-injection 工具面重审；
- 在用户明确要求后创建真实 `schedule` 周节奏任务并实测首两轮投递。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 强化 [ARCHITECTURE.md#四条不可换的边界](../../../docs/design/ARCHITECTURE.md#四条不可换的边界) 与 [OPERATIONS.md#隐私权限与边界](../../../docs/operations/OPERATIONS.md#隐私权限与边界)；同步 `DATA-CONTRACT.md` 业财口径隔离说明与 `CONTRACT-TEST-MAP.md` 的 `AR-02` / `OP-04` 及指纹。 |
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

**开工：** 2026-12-19。**红：** 新建 `tests/tools/mcp-readonly-guard.tooling.test.ts` 与 `tests/engine/customization-ports.contract.test.ts` 跑 `node --test` → exit 1（0 pass / 3 fail：旧守卫放行 `mcp__kingdee__unknown_op` 与 `mcp__mail__send_email`）。对抗走查后再补 camelCase/`reply`/`forward`/`trigger`/`push`/`sign`/`xoxb-`/URL 密钥红测 → exit 1，修复后转绿。

**变更：** 新增 `src/engine/guard-policy.ts`（单调默认拒绝、camelCase 拆分写动词拦截、`load_tools` 原子校验、DSH `0.3.0-rc.4` `llm-deepseek`/`llm-pi-ai` overlay YAML 导出与密钥零回显阻断）；升级 `createReadBoundaryGuard(ctx, config)`；`table-specs.ts`/`overview.ts`/`home.ts`/`host/index.ts` 增加可选 `财务/应收对账.csv` 双轨对账（绝不混算、不单撑非空快照）与 `原始资料/L1/来源状态.json` 滞后天数穿透；新增 `src/client/customization-view.ts`（无 `routeFreeformQuery` 假模拟器、整数 bps 校验预览）；新增 `probes/overlay-dump-smoke.ts` 与 `imperfect-reality` 页面状态 fixture；同步文档与 `CONTRACT-TEST-MAP.md`。

**逐条验收：**

| 验收标准 | 结果 | 证据 |
|---|---|---|
| 1 默认拒绝守卫闭环 | pass | `mcp-readonly-guard.tooling.test.ts` 覆盖未授权 MCP、`bash`/`run_code`/`team_task_create`、`mcp-resources`、`load_tools` 批校验、camelCase 与额外写动词单调拦截 |
| 2 规则导出与 M1 联动到分 | pass | `mergeRules()` 零告警回环；`computeOverviewFiguresForThreshold` 7 档逐分一致；缺商机表 `thresholdPreviewPool: null` |
| 3 keyless 与 DSH CLI 真实只读校验分层 | pass | `customization-ports.contract.test.ts` + `probes/overlay-dump-smoke.ts`（验证 `llm-deepseek` 与 `llm-pi-ai` 且 `xoxb-`/`sk-`/`ghp_` 零回显） |
| 4 不完美现实态穿透 | pass | `probe:page:states` 的 `imperfect-reality`（9 天滞后 + `金蝶云星空` ¥2,450,000 双轨独立对账）exit 0 |
| 5 Layer B 边界诚实 | pass | `presets/deals.patch.yml` 零改动；未触碰全局/共享 profile、未建真实 `schedule`、未调任何外部 API |

审查：通过 — 独立子代理 Adversarial Verifier（`ca062136-51e2-4f43-a017-56a9ba1e0bf4`，2026-12-19）；捕获 2 P1 + 3 P2（camelCase/写动词绕过、`xoxb-` 与 URL 密钥绕过、缺商机表造假预览、浮点 bps 与越界 JSON、仅对账表 `DATA_EMPTY` 漏判），全部先红后绿修复。

**未验证边界：** Layer B（真实 ERP/邮箱/飞书连接器与凭证、修改 `presets/deals.patch.yml`、创建真实 `schedule`）未获授权且未执行；`ctx.tools.guard` 对真实外部 MCP 服务端的实机运行未测试。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/engine/table-specs.ts",
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/src/client/customization-view.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/tools/mcp-readonly-guard.tooling.test.ts",
    "tests/engine/customization-ports.contract.test.ts",
    "tests/engine/xlsx.test.ts",
    "probes/overlay-dump-smoke.ts",
    "probes/page-inspect.ts",
    "probes/page-states.ts",
    "package.json",
    "notes/implemented/architecture/2026-12-19-default-deny-mcp-guard-and-customization.md"
  ],
  "criteria": [
    { "criterion": "默认拒绝守卫闭环", "result": "pass", "evidence": "mcp-readonly-guard.tooling.test.ts exit 0" },
    { "criterion": "规则导出与 M1 联动到分", "result": "pass", "evidence": "customization-ports.contract.test.ts + 对抗 7 档逐分验证" },
    { "criterion": "keyless 与 DSH CLI 真实只读校验分层", "result": "pass", "evidence": "pnpm probe:overlay (llm-deepseek + llm-pi-ai) exit 0" },
    { "criterion": "不完美现实态穿透", "result": "pass", "evidence": "pnpm probe:page:states imperfect-reality exit 0" },
    { "criterion": "Layer B 边界诚实", "result": "pass", "evidence": "git diff presets/deals.patch.yml 为空；Layer B 单列 unverified" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm probe:overlay", "exit": 0 },
    { "command": "pnpm probe:page:states", "exit": 0 }
  ],
  "unverified": [
    "Layer B：真实金蝶/飞书/邮箱/IMAP 连接器与凭证、改 presets/deals.patch.yml 与真实 schedule 创建",
    "真实外部 MCP 服务端工具注册与执行期守卫联动测试"
  ]
}
```

## 反例走查

**执行者：** 独立子代理 Adversarial Verifier（`ca062136-51e2-4f43-a017-56a9ba1e0bf4`，非实现者）；日期 2026-12-19。

**命令与试过的输入/状态：** 尝试绕过 `evaluateGuardDecision` / `createReadBoundaryGuard`（大写、camelCase `sendEmail`/`deleteDoc`/`createVoucher`/`readAndDelete`、`reply`/`forward`/`trigger`/`push`/`sign`、污染 `allowedMcpTools`、`load_tools` 批夹带）；测试 `xoxb-`、`https://example.com/sk-leak-123`、`ghp_`、`http://`；测试缺商机表预览、浮点 `1.005` / 越界 `150` bps、仅 `财务/应收对账.csv` 目录与 `来源状态.json` 符号链接逃逸。

**结果：** 捕获 2 个 P1 与 3 个 P2，已全部补红测并修复转绿；扩展 `overlay-dump-smoke.ts` 同步校验 `llm-pi-ai` 与 `xoxb-`/URL 密钥拒绝。

**发现：** 无未解决的 P0/P1/P2；确认无 `routeFreeformQuery` 且 `presets/deals.patch.yml` 未改。

**未覆盖：** 无真实外部 MCP/ERP/邮箱服务与 API Key；Layer B 独立待授权。

## 关闭条件

Layer A 全部验收标准通过，`pnpm check` 与对应探针退出 0，真实只读 `dsh --dump-config` 校验通过，文档/Agent Note/合同指纹同步，非实现者反例走查与审查完成（Layer B 如尚未授权则保留在后续独立卡片/未验证边界），`去向` 换为 live Markdown 链接并与归档同变更。
