---
status: 已结
opened: 2026-12-18
---

# 生意管家产品壳：默认中文、双语界面、品牌与侧栏清理

> 立卡：2026-12-18 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — 本卡「落地记录」（启动说明见 [OPERATIONS.md](../../../docs/operations/OPERATIONS.md)）

**问题与期望结果：** 2026-12-18 用户指出：生意管家要支持中文和英文，但启动缺省应当用中文；同时启动页还像 DSH 开发者工具——侧栏顶部是「deepseek HARNESS」，下面有 Plugins、Automation tasks、More、Workspaces、Default workspace，对老板没有意义，应当换成对生意管家有意义的内容，其余剔除。期望：默认中文、可切英文；启动壳用自己的图标和名字；侧栏只留老板用得上的入口。
**当前情况：** DSH 客户端已有中英字典，Settings → General → Language 可切换；但首次打开默认跟随浏览器语言（本机 headless Chrome 是英文），`ui-brand-official` 占着 `sidebar.brand.mark` / `sidebar.brand.name`，侧栏还挂着通用 DSH 导航。引擎 `overview` / `health` / `quote` 生成的解释句、未知原因与口径句仍是中文。
**未决问题：** 英文模式下的引擎生成正文（结论理由、未知原因、计算口径句）仍是中文。这是既有延后项（「英文界面只翻译外壳，引擎正文仍为中文」，见 [框架评审遗留](2026-12-17-post-framework-review-iteration.md)）；本轮先交付产品壳（默认中文、品牌、导航、固定 UI 文案双语），不把外壳双语说成整包已翻译。是否全量翻译引擎正文需用户决定，另开卡或在本卡续推。
**下一步：** 完成产品壳改动与真实页面验证；英文引擎正文的翻译范围单独确认。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** [notes/README.md](../../../notes/README.md) 记录「当前只有一个读者语言；不引入配对/翻译门禁」，[UX 第一版方向](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-first-version.md) 把「中英文：中文为主，保留现有 en/zh 外壳字典」列为第一版边界。硬件没有否决默认中文/品牌变化的决定；本卡只改启动壳，不改数据合同与算数口径。
- **DSH 机制依据：** 运行版 DSH 0.3.0-rc.4 的 `@deepseek-ai/dsh-client-locale` 说明：未存 `locale.preference` 时按浏览器语言，fallback 英文；`locale` 是 profile 条目，用户选择写入 profile patch；命令层 `--patch` overlay 优先于 profile patch，会拒绝被覆盖的设置写入。`@deepseek-ai/dsh-client-ui-brand-official` 的 `sidebar.brand.mark` / `sidebar.brand.name` 是 `single` slot，`priority` 更小者胜；官方同名 slot 默认 priority 0。`sidebar.workspaces` 的 `data-sidebar-workspace-header` 与 `data-row-key` 是 `dsh-client-ui-workspace` 的集成标记。
- **仍需决定：** 引擎生成正文的英文翻译；是否把「每周节奏」等 agent 行为也改成英文回复。本轮不动 preset（preset 声明改动需用户明确授权）。
- **相关：** [ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md) · [VERIFICATION.md](../../../docs/verification/VERIFICATION.md) · [ds-deals-butler client AGENTS](../../../packages/dsh-deals-butler/src/client/AGENTS.md)

## 方案与取舍

- **默认中文放在 bundle 层。** 在 `packages/dsh-deals-butler/cordis.patch.yml` 给 `locale` 条目加 `config.preference: zh`。它低于 profile patch：用户从 Settings → General → Language 选 English 后仍能覆盖并持久化。不放进 `tools/harness.patch.yml` 的 `--patch`（命令行 overlay 会拒绝设置写入），也不靠浏览器语言碰运气。
- **品牌用 priority 覆盖，不卸载官方插件。** 在客户端的 `sidebar.brand.mark` / `sidebar.brand.name` 注册我们自己的「账本」图标与 `brandName`（中：生意管家；英：Business butler），priority 设为 -1 高于官方默认 0；保留 `ui-brand-official` 以保留空首页的 whale 动画。文档标题与 favicon 在客户端 shell effect 里改为生意管家与同一图标（默认页标题原为 `DeepSeek Harness`，浏览器 tab 旧 favicon 是 DSH 的）。
- **侧栏清理只在隔离 harness overlay。** `tools/harness.patch.yml` 禁用 `ui-plugin-manager`、`ui-schedule`、`entry-customization`：去掉 Plugins、Automation tasks、面板 More。用 `dsh-client-ui-workspace` 的稳定数据属性隐藏 Workspaces 头部和 workspace folder 行，保留会话列表本身、New Session 与设置入口（语言切换要能在设置里用）。不整体卸掉 `ui-workspace`，否则没有历史会话列表。
- **双语范围。** 新增 `brandName` / `sidebarLabel` 两个 en、zh 键并保持 key parity；固定 UI 文案走已有客户端字典。引擎正文的英文翻译不在本轮（见未决问题）。
- **不做：** 不改数据合同与引擎算数；不改 preset 声明；不手写共享/全局 profile；不创建 schedule。

## 验收标准

1. **默认中文。** 全新隔离 harness 没有任何 locale 用户覆盖时，首屏直接是中文（本周三问、只读、数据与口径），不依赖浏览器语言；`packages/dsh-deals-butler/cordis.patch.yml` 的 `locale.config.preference` 为 `zh`，客户端字典 en/zh key 对齐。
2. **仍可切英文。** profile patch 写入 `locale.preference: en`（模拟 Settings → General → Language 的用户选择）后重启，界面 chrome 与新增的 brand/sidebar 文案为英文；该覆盖不被 bundle 默认拒绝。
3. **品牌。** 真实页面侧栏显示生意管家（英文模式 Business butler）与我们自己的账本图标；`sidebar.brand.mark` / `sidebar.brand.name` 的注册 priority 小于 0，覆盖官方品牌，不出现 deepseek HARNESS；页面 `document.title` 与 favicon 也换成生意管家及同一图标。
4. **侧栏瘦身。** 真实页面侧栏不再出现 Plugins、Automation tasks、面板 More、Workspaces 标题或 workspace folder 行；保留 New Session、本周三问面板、会话列表和设置入口。
5. **验证面。** `pnpm check`、`pnpm probe:harness`、`pnpm probe:page --url <实际 URL>` 通过；真实页面截图确认默认中文与品牌/侧栏；未验证的真实模型回合与引擎英文正文明确记录。
6. **边界记录。** 英文模式下的引擎生成正文仍未翻译，写进未验证边界，不把它说成已完成。

## 落地记录

**开工：** 2026-12-18。范围：默认中文、品牌槽与页面标题/favicon、harness 侧栏清理、固定 UI 双语文案与测试；不改引擎正文、数据合同、preset。

**红：** 先加会失败的断言再实现。`node --test tests/client/client-module.test.ts tests/tools/harness.test.ts` 失败：品牌 slot 只期望有 `main` 与 `sidebar.panellist`（缺 `sidebar.brand.mark` / `sidebar.brand.name`）；`cordis.patch.yml` 无 locale 条目导致读取 `config` 抛 `TypeError`；`ui-plugin-manager` 没有被 disabled。

**变更：**
- `packages/dsh-deals-butler/cordis.patch.yml`：`locale.config.preference: zh` bundle 默认。
- `packages/dsh-deals-butler/src/client/index.ts`：新增 brand mark / brand name（priority -1）；新增 `brandName`、`sidebarLabel` 中英字典；面板 label 改「本周三问 / This week」；shell effect 注入侧栏精简 CSS、替换 favicon 与 document.title 中的 DSH 名称。
- `tools/harness.patch.yml`：禁用 `ui-plugin-manager`、`ui-schedule`、`entry-customization`。
- `tests/client/client-module.test.ts`、`tests/tools/harness.test.ts`：品牌注册、优先级、默认 locale、侧栏 overlay 的红绿守卫。
- `docs/operations/OPERATIONS.md`：启动说明补默认中文、品牌、侧栏与英文边界。
- `docs/verification/VERIFICATION.md`、`docs/product/ROADMAP.md`、`_backlog/issues/README.md`：验证记录、待落地计数与活跃索引同步。

**绿：** `pnpm build` 后 `node --test tests/client/client-module.test.ts tests/tools/harness.test.ts` 14/14 pass；`pnpm check` 通过（164 tests、verify ok、gate-negative ok）；`pnpm probe:harness` 通过（隔离安装、preset、skills、工具可见性）；`pnpm probe:page` 隔离走查通过；对运行中的实际 URL 执行 `PAGE_SMOKE_SCREENSHOT_DIR=/tmp/deals-shots-final pnpm probe:page --url '<URL>'` 通过（首屏中文、三问、只读、数据与口径抽屉、`/deals-butler/snapshot` 200，无 console/API 错误）。截图确认侧栏只剩品牌「生意管家」、新会话、本周三问与会话区/设置。

**逐条验收：**

| 验收标准 | 结果 | 证据 |
|---|---|---|
| 1 默认中文 | pass | bundle `cordis.patch.yml` 的 `locale.config.preference=zh`；临时删去 profile 的 locale 覆盖重启后，1440 截图/实测首屏为「本周三问」「只读」「数据与口径」「重新读取」；`document.title` 为「生意管家」；`pnpm test` 校验该默认与 en/zh key 对齐。 |
| 2 仍可切英文 | pass | 在隔离 harness 的 `runtime/harness-home/profiles/business-butler/cordis.patch.yml` 加 `locale.preference: en`（Settings → General → Language 写入的同一字段）并重启：首屏 chrome 为 English（This week's three questions / Read-only / Data & basis / Refresh），标题为 Business butler；随后还原该文件为中文默认。未从设置页实际点击验证。 |
| 3 品牌 | pass | 客户端在 `sidebar.brand.mark` / `sidebar.brand.name` 注册 priority -1；`tests/client/client-module.test.ts` 断言两条注册和优先级；实际页面侧栏为「生意管家」+ 账本图标，无 "deepseek HARNESS"；实测 `document.title`=生意管家，favicon 两条 link 的 href 为 `data:image/svg+xml,...`（本插件图标）。 |
| 4 侧栏瘦身 | pass | `tools/harness.patch.yml` disabled ui-plugin-manager / ui-schedule / entry-customization，`tests/tools/harness.test.ts` 断言；实际页面截图无 Plugins / Automation tasks / 面板 More / Workspaces 标题或 workspace folder 行，保留新会话、本周三问与会话区/设置入口。 |
| 5 验证面 | pass | `pnpm check`、`pnpm probe:harness`、隔离 `pnpm probe:page` 与运行实例的 `pnpm probe:page --url` 均通过；真实截图 `/tmp/deals-shots-final/01-home.png`。 |
| 6 边界记录 | pass | 未决问题与「未验证」写明：英文模式下引擎生成的结论理由/未知原因/口径句仍为中文；本轮不把外壳双语说成整包翻译。 |

**未验证边界：** 未逐项走 Settings → General → Language 的点击路径（只验证了它写入的 profile 字段与重启后的英文界面）；未在真实模型回合/英文模式下检查工具输出与引擎正文；未做人工可用性走查。

审查：通过 — 自审（2026-12-18；范围：客户端品牌 slot、bundle locale 默认、harness 侧栏 overlay、测试与 OPERATIONS 同步）。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/cordis.patch.yml",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tools/harness.patch.yml",
    "tests/client/client-module.test.ts",
    "tests/tools/harness.test.ts",
    "docs/operations/OPERATIONS.md",
    "docs/product/ROADMAP.md",
    "docs/verification/VERIFICATION.md",
    "_backlog/_archived/settled_issues/2026-12-18-bilingual-brand-harness-shell.md",
    "_backlog/_archived/research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md"
  ],
  "criteria": [
    { "criterion": "默认中文：全新隔离 harness 首屏直接中文，bundle locale.config.preference 为 zh，客户端 en/zh key 对齐", "result": "pass", "evidence": "cordis.patch.yml；tests/client/client-module.test.ts；实际 1440 截图与 document.title=生意管家" },
    { "criterion": "仍可切英文：profile 的 locale.preference 覆盖 bundle 默认，chrome 与新增文案切英文", "result": "pass", "evidence": "临时 profile patch 写入 locale.preference: en 后重启实测 This week's three questions / Read-only；随后还原" },
    { "criterion": "品牌：sidebar.brand.mark/name 以 priority -1 覆盖官方品牌，显示生意管家与账本图标，title/favicon 同步", "result": "pass", "evidence": "tests/client/client-module.test.ts；实际页面侧栏截图；document.title 与两条 icon link href" },
    { "criterion": "侧栏瘦身：无 Plugins、Automation tasks、面板 More、Workspaces 标题与 folder 行，保留会话/设置入口", "result": "pass", "evidence": "tools/harness.patch.yml；tests/tools/harness.test.ts；/tmp/deals-shots-final/01-home.png 截图" },
    { "criterion": "验证面：pnpm check、pnpm probe:harness、隔离与运行实例 pnpm probe:page 通过", "result": "pass", "evidence": "pnpm check（164 tests）；pnpm probe:harness；pnpm probe:page；pnpm probe:page --url <actual URL>" },
    { "criterion": "边界记录：英文模式下的引擎生成正文未翻译，明确写入未验证边界", "result": "pass", "evidence": "本卡未知与未决、落地记录未验证边界、VERIFICATION.md 同日条目" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "pnpm probe:page", "exit": 0 },
    { "command": "pnpm probe:page --url <actual URL>", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 }
  ],
  "unverified": [
    "英文模式下的引擎生成正文（结论理由、未知原因、计算口径句）仍为中文",
    "未逐项走 Settings → General → Language 的点击路径；只验证它写入的 profile 字段与重启后的英文界面",
    "未在真实模型回合/英文模式下检查工具输出与引擎正文",
    "未做人工可用性走查；1440 宽无头截图只证明渲染与布局，不证明视觉/可用性验收"
  ]
}
```

## 关闭条件

1–5 条验收标准在真实隔离 harness 上验证通过，`pnpm check` 与探针绿；英文引擎正文的未决边界被明示或另开卡。满足后卡上补 `json issue-evidence`、`审查：` 与 `可关闭：是`，再按流程归档。
