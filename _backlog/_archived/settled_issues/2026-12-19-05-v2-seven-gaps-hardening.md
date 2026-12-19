---
status: 已结
opened: 2026-12-19
---

# V2-05：七项残余缺口收口与真实运行态加固

> 立卡：2026-12-19 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md)、[OPERATIONS.md](../../../docs/operations/OPERATIONS.md)、[tools/export-overlay.ts](../../../tools/export-overlay.ts)、[双层只读守卫与定制化 Note](../../../notes/implemented/architecture/2026-12-19-default-deny-mcp-guard-and-customization.md)、[会话桥与证据联动 Note](../../../notes/implemented/architecture/2026-12-19-session-bridge-and-toolview-evidence.md)

**问题与期望结果：** V2 序列 `00–04`（提交 `300080a`）已落地主骨架，但对照源码与本机 DSH `0.3.0-rc.4` 运行时复核 7 项实质缺口后，仍有 2 处运行态真 Bug、2 处安全/路径越界隐患和 3 处未闭环产品工程债：
1. 报价沙盒把小数人天（如 `12.5`）格式化进输入框却用 `parseStrictInt` 校验，导致真实小数人天报价一打开就永久脏态死锁；Rule 3 仅在有逾期回款时触发，48h 临期商机在无逾期时被静默吞掉。
2. Host `workspaceBinding.expectedWorkspaceDir` 无条件取 `dirname(dataDir)`，若 `DEALS_DATA_DIR` 指向普通业务目录（非 `.../生意管家`）会把父目录挂为会话工作区，扩大只读沙箱面；Host 与 Tools 的默认数据目录解析也未共享单一事实源。
3. `deals-tools` 只挂了 `ctx.tools.guard`，尚未叠加 `ctx.tools.restrict` 隐藏未授权的继承工具（如 `mcp-resources` 或全局 MCP）；`readonly-guard-policy.json` 只在启动时读一次不热更；overlay 生成器缺 DSH `0.3.0-rc.4` MCP 挂载与屏蔽无守卫默认 preset 的模板。
4. 规则工作室用 `Math.round(bps/100)` 截断小数百分比且只导出 3 个字段，客户原 `规则.json` 中的自定义阶段概率/风险阈值会被覆盖丢失，且缺一键复制/下载闭环。
5. `sidebarRightTabs` 用同步 `ctx.effect(() => ctx.get(...))` 可能在右侧栏后加载时漏注册，缺 `sidebar.right.pane.tab.title` 与 `ctx.inject` 响应式注册。
6. 顶栏主题按钮读取 `themeService.getTheme()`（实际返回 `ThemeSnapshot` 对象）误判为字符串且误改全局主题偏好；`RhythmView` / `CustomizationStudio` / `QuoteSandboxPanel` / `HomeView` 仍有硬编码中文绕过 `t()`。
7. 老板首页「数据与接入」混入了开发级 MCP 白名单编辑器与 Cordis YAML `<pre>`，既干扰老板又缺乏管理员可用 CLI 闭环。

期望结果：按用户（项目 owner）2026-12-19 授权，一次性把以上 7 项全部按先红后绿、独立反例走查与 `pnpm check:full` 收口落地，不改 `presets/deals.patch.yml`、不碰任何已有 DSH profile、不自动创建 `schedule`、不 `git push`。

**当前情况：** 全部 7 项缺口与独立反例走查捕获的 2 个 P0、5 个 P1、5 个 P2 已先红后绿修复并验证通过，已归档。
**未决问题：** 真实脱敏企业账本、真实 LLM API Key 多轮 `toolview` 实测、实时外部 MCP 服务端连接及人工视觉走查留待阶段 B，诚实记在 `unverified`。
**下一步：** 已结归档；阶段 B 凭真实账本与测试 API Key 进入真实世界验证。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 已核对并同步更新 [2026-12-19-default-deny-mcp-guard-and-customization.md](../../../notes/implemented/architecture/2026-12-19-default-deny-mcp-guard-and-customization.md)（升级为 `ctx.tools.restrict` + 热读 `ctx.tools.guard` 双层防线，并将开发级 YAML/MCP 生成拆出为 `tools/export-overlay.ts`）与 [2026-12-19-session-bridge-and-toolview-evidence.md](../../../notes/implemented/architecture/2026-12-19-session-bridge-and-toolview-evidence.md)（加固 `data-dir.ts` 单源路径防越界与 `ctx.inject(['sidebarRightTabs'])` 响应式注册）。

## 方案与取舍

1. **小数人天与临期警报（缺口 1）：** 在 `quote-core.ts` 新增零依赖 `parsePersonDaysInputToHundredths`（支持 0–2 位小数，`0.01–100,000` 天）与 `formatBpsAsPercentInput`；`sandbox-view.ts` 改用前者并让快捷筹码保留小数；`home.ts` Rule 3 在 `overdueItems.length === 0 && closingSoonDeals.length > 0` 时独立发出 `closing-soon-deadline` 警告卡。
2. **数据目录单源与工作区防越界（缺口 2）：** 新增 `src/engine/data-dir.ts` 导出 `resolveDefaultDataDir` 与 `resolveExpectedWorkspaceDir`（仅 `basename === '生意管家'` 时取 `dirname`，否则用 `dataDir` 本身；对 `/`、`$HOME`、`$HOME` 父目录、`tmpdir()`、`/tmp`/`/private/tmp`/`/var/tmp`/`/private/var/tmp` 及指向它们的符号链接返回 `autoCreateAllowed: false`）；Host 与 Tools 共用同一解析函数，`launchDealsSession` 保留 `/` 路径并在 `autoCreateAllowed === false` 时返回 `WORKSPACE_UNSAFE_ROOT`。
3. **双层只读守卫与 MCP Overlay（缺口 3）：** `deals-tools` 在注册完 5 个自有工具后挂载 `ctx.tools.restrict`（基于 `computeAllowedInheritedTools` 隐藏未授权继承工具，`getAll()` 抛错时 fail-closed 回退 `allow: []`，并监听 `tools/change` 刷新）与 `ctx.tools.guard`（按 `ino`/`mtimeMs`/`ctimeMs`/`size` 热读 `readonly-guard-policy.json`，损坏即 fail-closed）；`guard-policy.ts` 的写动词检查支持 `_`/`-`/`.`/`/`/`:` 与 camelCase 拆分且只查原始工具名，禁止将 `mcp__<srv>__load_tools` 写入白名单并统一支持合法 DSH serverName 的 `load_tools` 原子批校验；`generateCordisOverlayYaml` 支持 DSH `0.3.0-rc.4` `dsh-mcp-client`（`expandTemplates: true` + `${credential:REF}` + `toolLoading: 'on-demand'` + 默认禁用 5 个无守卫内置 preset）。
4. **增量 `规则.json` 导出（缺口 4）：** `rules-core.ts` 新增 `buildIncrementalRulesExport`（对 `base` 与 `edits` 均强制 `RULE_LIMITS` 边界校验），保留客户原有 `stageProbabilitiesBps` / `risk.*` / 其他 `quote.*` 自定义字段；`rules.ts` 与 `home.ts` 透传 `rulesOverrides`；前端使用 `formatBpsAsPercentInput` 精确回填，提供复制/下载 `规则.json` 并在输入非法时为 `<pre>` 标 `.stale`。
5. **右栏响应式注册（缺口 5）：** `toolview.ts` 在 `typeof ctx.inject === 'function'` 时通过 `ctx.inject(['sidebarRightTabs'], ...)` 注册证据 tab，并补齐 `sidebar.right.pane.tab.title`。
6. **跟随宿主主题与双语零漏网（缺口 6）：** 移除老板面板顶栏的全局主题手切按钮与未用的 `sun`/`moon` 图标及 `dsh-client-ui-theme` 声明，纯用 `--dsw-alias-*` 跟随宿主浅/深色；将 `RhythmView`、`CustomizationStudio`、`QuoteSandboxPanel`、`OverviewSection`、`HomeView` 与 `bridgeStatus` 的全部硬编码中文 UI 壳层文案收进 `locales.ts`，并补英文零中文 UI 漏网类级守卫。
7. **老板界面与管理员 CLI 分离（缺口 7）：** 老板「规则与血缘」视图只留「已读与血缘」和「业务规则口径」两张业务 tab；开发级 Cordis overlay YAML 与 `readonly-guard-policy.json` 拆至零依赖独立 CLI [tools/export-overlay.ts](../../../tools/export-overlay.ts)（采用独立 `--mcp-http-cred` 与 `--mcp-stdio-arg` 避免重载 URL 冒号与逗号），经真实 `dsh --profile web --patch --dump-config` 校验。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 更新 [ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md) 与 [OPERATIONS.md](../../../docs/operations/OPERATIONS.md) 中的双层守卫（`restrict`+`guard`）、工作区绑定防越界、宿主主题跟随与 `tools/export-overlay.ts` 合同，同步 [CONTRACT-TEST-MAP.md](../../../docs/verification/CONTRACT-TEST-MAP.md) 21 条条款与 SHA-256 指纹；`pnpm verify` 检验。 |
| 状态 | 覆盖小数人天（`12.5`/`0.01`/`12.345`/`-50`）、无逾期有 48h 临期商机、已有自定义 `规则.json` 增量导出、非法输入 `.stale`、策略文件缺失/同 mtime+size 替换热读/损坏 fail-closed、`getAll()` 抛错时 `restrict` fail-closed、`sidebarRightTabs` 延后就绪、英文 UI 渲染；由 `tests/engine/seven-gaps-core.contract.test.ts`、`tests/tools/dual-guard-and-overlay-cli.tooling.test.ts`、`tests/client/v2-seven-gaps-ui.client.test.ts` 验证。 |
| 边界 | 人天小数越界/0/3 位小数/溢出；`dataDir` 非 `生意管家`、根路径 `/`、`$HOME`、`/tmp`/`/var/tmp`/`realpathSync(tmpdir())` 及指向它们的符号链接拒绝自动创建工作区；`RULE_LIMITS` 越界覆盖剥离；`.`/camelCase 写动词与 `mcp__kingdee___load_tools` 绕过拦截；`--mcp-http` `:action` URL 与 `--mcp-stdio-arg` 含逗号参数保留；明文密钥零回显拒绝。 |
| 多出口 | `resolveDefaultDataDir`/`resolveExpectedWorkspaceDir` 单源落 `src/engine/data-dir.ts` 供 Host 与 Tools；`parsePersonDaysInputToHundredths`/`formatBpsAsPercentInput` 落 `quote-core.ts`；`buildIncrementalRulesExport` 落 `rules-core.ts`；`evaluateGuardDecision`/`computeAllowedInheritedTools`/`generateGuardPolicyJson`/`generateCordisOverlayYaml` 落 `guard-policy.ts` 供 Tools、CLI 与探针共用。 |
| 信任边界 | `ctx.tools.restrict({ allow })` 在真 DSH `0.3.0-rc.4` 中隐藏 `list_mcp_resources`/`list_mcp_resource_templates`/`read_mcp_resource`（`probes/harness-smoke.ts` 实测）；策略文件损坏 fail-closed；MCP overlay 仅接受 `${credential:REF}` 且默认禁用 5 个未守卫内置 preset；`presets/deals.patch.yml` 零改动；绝不写任何已有 DSH profile。 |
| 漂移 | 同步旧 Agent Notes、文档、合同指纹、`tools/README.md`、`VERIFICATION.md`、`ROADMAP.md` 与 `package.json`（移除未用 `ui-theme`）；移除顶栏主题按钮与老板页开发 YAML 后同步清理未用 `sun`/`moon` 图标与旧文案键，中英 242 键 100% 对称。 |

## 验收标准

1. **小数人天与临期警报：** 含 `12.5` 人天的报价在沙盒首开不报脏态，支持 0–2 位小数修改与小数快捷筹码并拒绝 `0`/负数/3 位小数；无逾期回款但有 48h 临期未签商机时，Rule 3 输出 `closing-soon-deadline` 警报卡。
2. **工作区绑定防越界与目录单源：** `dataDir=/tmp/.../deals-custom` 时 `expectedWorkspaceDir` 为该目录自身（不升级到父目录）；`dataDir=.../生意管家` 时为其父目录；`/`、`$HOME`、`/tmp`/`/var/tmp`/`realpathSync(tmpdir())` 及指向它们的符号链接返回 `autoCreateAllowed: false` 且 `launchDealsSession` 返回 `WORKSPACE_UNSAFE_ROOT`；Host 与 Tools 共用 `resolveDefaultDataDir`。
3. **双层只读守卫与热读：** `deals-tools` 调用 `ctx.tools.restrict` 隐藏未授权继承工具并在 `getAll()` 抛错时 fail-closed，真实 `pnpm probe:harness` 证实 `deals` preset 不再暴露 `list_mcp_resources`/`list_mcp_resource_templates`/`read_mcp_resource`；`readonly-guard-policy.json` 修改后（含同 mtime+size 替换）无需重启生效，损坏时 fail-closed；`.`/camelCase 写动词与 `load_tools` 变体均被拦截。
4. **增量 `规则.json` 导出：** `62.5%` / `12.25%` 无 `Math.round` 截断；导出强制 `RULE_LIMITS` 并保留原有 `stageProbabilitiesBps`、`risk.*` 与其他 `quote.*` 自定义项，通过 `mergeRules` 零警告回环，UI 提供复制/下载与非法输入 `.stale` 标记。
5. **`sidebarRightTabs` 响应式注册：** 晚就绪的 `sidebarRightTabs` 通过 `ctx.inject` 成功注册证据 tab，并补齐 `sidebar.right.pane.tab.title`。
6. **宿主主题与双语零漏网：** 老板面板顶栏无全局主题切换按钮；英文环境下 `HomeView`、`OverviewSection`、`CustomizationStudio`、`RhythmView`、`QuoteSandboxPanel` 与 `bridgeStatus` 无硬编码中文 UI 壳层漏网，中英字典键完全对称。
7. **老板界面与管理员 CLI 分离：** 老板「规则与血缘」视图移除 MCP 白名单与 Cordis YAML 编辑器；新 CLI `tools/export-overlay.ts` 生成 LLM + 只读 MCP（独立 `--mcp-http-cred` / `--mcp-stdio-arg`）+ 禁用 stock presets 的 DSH `0.3.0-rc.4` overlay 与校验通过的 `readonly-guard-policy.json`，拒绝明文密钥与写动词工具，并通过真实 `pnpm probe:overlay`（`dsh --profile web --patch --dump-config`）。

## 落地记录

**开工：** 2026-12-19。**范围：** 阶段 A 七项残余缺口收口与真实运行态加固。

- **首轮红：** 新建 `tests/engine/seven-gaps-core.contract.test.ts`、`tests/tools/dual-guard-and-overlay-cli.tooling.test.ts`、`tests/client/v2-seven-gaps-ui.client.test.ts`，执行 `node --test ...` → **exit 1（11 fail / 0 pass）**，实证 `12.5` 人天 `aria-invalid="true"` 死锁、非 `生意管家` 目录升级到父目录、`ctx.tools.restrict` 未调用、`readonly-guard-policy.json` 不热读、缺少增量导出与 CLI、顶栏主题按钮与硬编码中文漏网。
- **首轮绿与实机探针：** 完成引擎/工具/Host/CLI/客户端实现后，`pnpm check`（208 tests、verify、gate-negative 12）、`pnpm probe:harness`（实证 `list_mcp_resources`/`read_mcp_resource` 已隐藏）、`pnpm probe:overlay` 与 `pnpm probe:v2` 全绿。
- **反例走查二次红→绿：** 独立非实现者子代理（`Adversarial Verifier`）捕获 **2 个 P0 + 5 个 P1 + 5 个 P2**；针对全部问题补写红回归断言 → `node --test ...` **exit 1（5 fail）**，逐项修复后 `pnpm build && node --test ...` **exit 0（12/12 pass）**，随后跑通完整 `pnpm check:full`。

审查：通过 — 独立非实现者子代理 `Adversarial Verifier` 2026-12-19 六格逃逸面反例走查 + 全部 2 P0 / 5 P1 / 5 P2 修复复验与 `pnpm check:full` 实机全绿。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/package.json",
    "packages/dsh-deals-butler/src/engine/data-dir.ts",
    "packages/dsh-deals-butler/src/engine/guard-policy.ts",
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/engine/quote-core.ts",
    "packages/dsh-deals-butler/src/engine/rules-core.ts",
    "packages/dsh-deals-butler/src/engine/rules.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/client/customization-view.ts",
    "packages/dsh-deals-butler/src/client/helpers.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/client/locales.ts",
    "packages/dsh-deals-butler/src/client/sandbox-view.ts",
    "packages/dsh-deals-butler/src/client/session-bridge.ts",
    "packages/dsh-deals-butler/src/client/styles.ts",
    "packages/dsh-deals-butler/src/client/toolview.ts",
    "tools/export-overlay.ts",
    "tools/README.md",
    "probes/harness-smoke.ts",
    "probes/overlay-dump-smoke.ts",
    "tests/engine/seven-gaps-core.contract.test.ts",
    "tests/tools/dual-guard-and-overlay-cli.tooling.test.ts",
    "tests/client/v2-seven-gaps-ui.client.test.ts",
    "tests/client/client-module.test.ts",
    "docs/design/ARCHITECTURE.md",
    "docs/operations/OPERATIONS.md",
    "docs/product/ROADMAP.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "docs/verification/VERIFICATION.md",
    "notes/implemented/architecture/2026-12-19-default-deny-mcp-guard-and-customization.md",
    "notes/implemented/architecture/2026-12-19-session-bridge-and-toolview-evidence.md"
  ],
  "criteria": [
    { "criterion": "小数人天与48h临期警报", "result": "pass", "evidence": "seven-gaps-core.contract.test.ts + v2-seven-gaps-ui.client.test.ts + v2-page-e2e.ts" },
    { "criterion": "工作区绑定防越界与目录单源", "result": "pass", "evidence": "seven-gaps-core.contract.test.ts (含 /tmp、realpathSync(tmpdir())、symlink to $HOME) + v2-seven-gaps-ui.client.test.ts (WORKSPACE_UNSAFE_ROOT)" },
    { "criterion": "双层只读守卫与热读", "result": "pass", "evidence": "dual-guard-and-overlay-cli.tooling.test.ts (含 P0-1/P0-2/P1-2/P2-2) + pnpm probe:harness 实机隐藏 mcp-resources" },
    { "criterion": "增量规则.json导出", "result": "pass", "evidence": "seven-gaps-core.contract.test.ts (含 P1-4 越界剥离) + v2-seven-gaps-ui.client.test.ts (62.5/12.25 精确回填、复制/下载、.stale)" },
    { "criterion": "sidebarRightTabs响应式注册", "result": "pass", "evidence": "v2-seven-gaps-ui.client.test.ts (延后 ctx.inject + tab.title) + client-module.test.ts (9 slots unload/reload)" },
    { "criterion": "宿主主题与双语零漏网", "result": "pass", "evidence": "v2-seven-gaps-ui.client.test.ts (无顶栏主题按钮；HomeView/OverviewSection/CustomizationStudio/RhythmView/QuoteSandboxPanel/bridgeStatus 英文零中文壳层)" },
    { "criterion": "老板界面与管理员CLI分离", "result": "pass", "evidence": "dual-guard-and-overlay-cli.tooling.test.ts + pnpm probe:overlay (dsh --profile web --patch --dump-config 实测 MCP + stock-preset-disabled)" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "真实客户脱敏 CSV/Excel 业务账本与复杂合并/脏表头实测（阶段 B）",
    "真实远端 LLM API Key 多轮会话中的 tool.call.toolview / sidebarRight.openContent 实机交互与提示注入抗性（阶段 B）",
    "真实外部 MCP 服务器进程挂接与 on-demand load_tools 实机联调（阶段 C Layer B 按户授权）",
    "浅/深双宿主主题人工视觉对比度、VoiceOver 与跨浏览器可用性走查（首页浏览器检查单）"
  ]
}
```

## 反例走查

**日期与执行者：** 2026-12-19，独立非实现者子代理 `Adversarial Verifier`（只读审计，未修改仓内文件）。

**试过的输入 / 状态 / 命令：**
- 对照本机 DSH `0.3.0-rc.4` 运行时源码（`dsh-tools`、`dsh-mcp-client`、`dsh-client-ui-sidebar-right`、`dsh-client-ui-sidebar-documentpreview`、`cordis`）与 `dsh --profile web --dump-config` 复核接口契约；
- 扫描 `src/client/` 全部文件与 `en`/`zh` 236 组字典键；
- 执行 3 轮只读 `node --input-type=module -e` 反例攻击：`.` 分隔写动词（`mcp__erp__order.delete`）、带 `_` serverName 的 `load_tools` 绕过（`mcp__kingdee___load_tools`）、macOS `/tmp`/`/var/tmp`/`realpathSync(tmpdir())`/指向 `$HOME` 与 `/` 的符号链接、`ctx.tools.getAll()` 在 `tools/change` 抛 `ToolRegistryUnavailableError`、`utimesSync` 同 mtime+size 策略替换、`tools/export-overlay.ts` 14 组极端参数（含 `:search` 路径与逗号参数）、`loadRules` 越界 `highConfidenceMinBps: 99999`、`QuoteSandboxPanel`/`OverviewSection`/`RhythmView` 英文 SSR 渲染。

**实际结果与发现的问题（均已先红后绿修复）：**
- **P0（2 项，已修）：** `P0-1` `WRITE_VERB_PATTERN` 漏 `.` 分隔符导致 `mcp__erp__order.delete` 等绕过且误查 `serverName`；`P0-2` `load_tools` 正则与白名单未禁 `mcp__<srv>__load_tools` 导致 `mcp__kingdee___load_tools` 跳过原子校验。
- **P1（5 项，已修）：** `P1-1` `isUnsafeAutoWorkspaceDir` 漏 macOS `/tmp`/`/var/tmp`/`realpathSync(tmpdir())` 及指向 `/` 与 `$HOME` 的符号链接；`P1-2` `ctx.tools.getAll()` 未包裹 `try/catch` 导致无 root 时解除 `restrict` 且启动期重复撕裂 5 次；`P1-3` `--mcp-http` 重载 URL 冒号破坏 `:search` 路径（改为独立 `--mcp-http-cred`）；`P1-4` `buildIncrementalRulesExport` 漏校验 `highConfidenceMinBps` 与 `edits.*` 的 `RULE_LIMITS`；`P1-5` `sandbox-view.ts`/`index.ts`/`session-bridge.ts` 残留 3 处英文模式硬编码中文。
- **P2（5 项，已修）：** `P2-1` `normalizePath('/')` 剥成空串误返 `WORKSPACE_MISMATCH`；`P2-2` 策略热读缓存补充 `ino` 与 `ctimeMs`；`P2-3` 沙盒人天快捷筹码保留小数并更新 `SANDBOX_INPUT_BOUNDS.personDaysMin = 0.01`；`P2-4` `CustomizationStudio` 非法输入时为 `<pre>` 加 `.stale` 视觉降权；`P2-5` 新增 `--mcp-stdio-arg` 保留逗号、清理未用 `sun`/`moon` 图标并同步全部文档与 Agent Notes。

**未覆盖边界与原因：** 独立子代理未在只读走查阶段重跑实时 headless Chrome 与真实外部 MCP 进程（由实现方在全量修复后通过 `pnpm check:full` 补跑隔离 DSH + Chrome 全探针；真实 LLM 回合、真实外部 MCP 服务端、真实脱敏业务账本与人工视觉走查留待阶段 B/C 并在 `unverified` 明示）。

## 关闭条件

全部 7 条验收标准通过，独立非实现者反例走查无未解决 P0/P1/P2，`pnpm check:full` 退出 0，文档/Note/合同指纹与 `ROADMAP.md` 同步，`去向` 已换为 live Markdown 链接并与归档同变更。
