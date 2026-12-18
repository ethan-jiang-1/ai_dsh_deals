---
status: 已结
opened: 2026-12-17
---

# 第一版 UX 实现：把本周三问落进 DSH 面板

> 立卡：2026-12-17 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md) · [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)

**问题与期望结果：** 第一轮界面设计已经有一份可点击的 [01–08 动态原型](../research/ux-ui-v1-prototype/round-one.html) 和 [研究草案](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-first-version.md)，但它还不是真实 DSH 里的页面。当前 `src/client` 仍是工程化的三问脚手架。期望按 [阶段一计划](2026-12-17-00-v01-stage-one-plan.md) 的第 01 步，把老板第一眼看到的页面做成：三问答案先出现，细节与依据按需展开，证据在抽屉里，未知、缺数据和演示数据显眼，只读且不放假按钮。
**当前情况：** 现有面板已能显示三问、证据摘录、未知、假设、来源、加载/失败态；有大量 React 组件与 view-model 测试。第一轮原型已用演示数据画出「本周三问」、证据抽屉、「数据与口径」、有数据/没有数据两个首启状态和深浅主题；没有在真实 DSH 页面做过视觉验证。首页与会话数据源绑定（02）、证据打开原文（03）和 L0 Excel 直读（04）是独立卡，不在本卡偷跑。
**未决问题（owner 2026-12-17 已决定）：** 用户 2026-12-17 已要求按本轮计划推进；01 按第一轮 01 方向执行。数据目录完整路径放在「数据与口径」、不占首屏；多报价沿用主报价/紧凑列表的既有快照口径；演示标记归 01 实现，由 Host 行/环境变量提供 `demo` 事实或引擎输出字段，不靠路径猜，并同步 DATA-CONTRACT/测试；页面验收用 `pnpm probe:page` 做隔离 harness 的渲染探针，视觉/可用性仍按浏览器检查单由人工确认；首页信任项按 01/08 边界分配；直接追问入口不在 01，等 02 后再定。若实现发现需要改数据合同或公共行为，先改对应卡/合同，不在本卡临时补造。
**下一步：** 按 [原型方向草案](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-first-version.md) 和 [DSH 界面能力](../research/ux-ui-v1-prototype/2026-12-17-dsh-ui-capabilities.md) 改 `packages/dsh-deals-butler/src/client`，补组件测试、`pnpm probe:page` 页面渲染探针与浏览器检查单；完成后把本序号的界面变化追加到 [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)。涉及的数据字段（如演示标记、结构化条款）先回写对应数据卡/合同，不在 UI 里临时补造。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 首页仍走 owner-only 只读 Host 路由（[首页读只读 Host 路由](../../../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md)）；不改只读边界（[V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)）。不改 Host 路由的 API 形状，除非另有决定；本卡只改展示层和必要的只读数据字段。
- **并入的评审项：** [框架评审汇总](2026-12-17-post-framework-review-iteration.md) 中的首页信任项（演示数据标识、证据 kind 标签、推断原因、周环比/回款证据、缺口措辞、风险详情/未知列表/重试与过期提示等）由本卡吸收；引擎和回归测试项归 08。
- **不并入：** 首页与会话同源（02）、点开真实原文（03）、多报价的引擎规则变更、直接追问入口（依赖 02）。本卡可以按现有快照显示多笔报价，但不新造默认选中规则。

## 方案与取舍

- **采用第一轮 01 的结构，不采用继续堆卡片的方案。** 首屏同时看到三问答案；数字/风险/条款层层展开；证据放到抽屉；未知与演示数据不藏在脚注。
- **只改展示层，不改口径。** 价格底线、毛利、风险 threshold、四类成本等仍由既有引擎输出；如需更短的结构化答案/条款，另改引擎与合同，不用前端截字符串。
- **只读 UI 的诚实边界。** 第一版不放「打开原文」「点采纳」这类当前不能兑现的按钮；第一版的证据抽屉只显示已有摘录与出处。等 03 再接真实原文。
- **主题和可访问性。** 继续只用 DSH 主题 token，不引外部依赖、iframe 或自绘应用根；展开/折叠、抽屉焦点管理、Esc、窄屏要一起实现。

## 验收标准

- 用户 2026-12-17 已要求按阶段一计划推进；本卡按第一轮 01 方向执行。
- 真实的 `src/client` 在独立 harness 页面上出现三问答案、展开依据、证据抽屉、数据与口径、无数据状态、演示标记；首页信任项按计划并入或明确排除。
- 相关纯视图与 React 组件测试覆盖新增状态与关键文案；`pnpm test`、`pnpm verify` 绿。
- 有真实页面观察记录；可用 `pnpm probe:page` 做隔离 harness 的页面渲染探针；没有浏览器控制时如实标「视觉未验证」，不能以组件测试替代。页面保持只读，不新增写入或对外动作。
- 本卡的界面变化已按 01 追加到 [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)，旧记录未被覆盖。
- 本卡的关闭与进度与实现同变更更新；原始需求/阶段一边界如有变化，先改 [阶段一计划](2026-12-17-00-v01-stage-one-plan.md)。
- 交付时更新 [ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md) 的首页 UI 说明（如果第一轮改变了实现边界），并保留设计记录的 01 条目。

## 落地记录

**开工：** 2026-12-17；用户要求按阶段一计划推进。范围：首页简报、证据抽屉、数据与口径、演示事实、刷新/空态与首页信任项；不动 02 的会话入口、03 的打开原文、04 的 Excel、05 的 L1、06 的节奏、07 的反馈埋点。

**红：** 先写 `tests/client/view-render.test.ts`（10 项）与 `tests/engine/home.test.ts`、`tests/engine/overview.test.ts`、`tests/host/host-route.test.ts`、`tests/tools/harness.test.ts` 的新断言；旧界面缺答案层、演示事实、数据抽屉与多报价状态（客户端 9 项失败），旧引擎/宿主缺 `demo` 字段、仍出现「最可能」、`start` 未设置 `DEALS_DEMO`（4 项失败）。见下方 gates 的当前绿结果。

**变更：** `src/client/index.ts` 重写为「本周三问」简报；`src/host/index.ts` 与 `src/engine/home.ts` 增加显式 `demo` 事实（`config.demo` / `DEALS_DEMO`，不按路径猜）；`src/engine/overview.ts` 去掉无计算依据的「最可能」；`tools/harness.ts` 在默认演示目录时设置 `DEALS_DEMO=1`；`probes/page-smoke.ts` 增加真实页面首屏/数据抽屉/风险证据抽屉断言与可选截图；组件、引擎、宿主、harness 测试同步；DATA-CONTRACT/ARCHITECTURE/OPERATIONS/包 README/tools/probes README 与设计演进同步；真实页面截图在 [screenshots/](../research/ux-ui-v1-prototype/screenshots)。

**逐条验收：**
| 验收标准 | 结果 | 证据 |
|---|---|---|
| 用户要求按第一轮 01 方向执行 | pass | 用户 2026-12-17 指令；本轮按 `round-one.html` 01 方向实现 |
| 真实客户端出现三问、展开、证据抽屉、数据与口径、无数据状态、演示标记 | pass | `pnpm probe:page` 检查首屏三问、演示横幅、数据抽屉、风险展开与证据抽屉；组件测试覆盖空态/缺表/刷新失败/多报价；截图 `01-home.png`、`01-data-drawer.png`、`01-risk-evidence.png`。无数据与刷新失败只在组件层验证 |
| 纯视图与组件测试覆盖新增状态，`pnpm test`、`pnpm verify` 绿 | pass | 客户端 10 项、client-module 3 项；`pnpm test` 66/66；`pnpm check` exit 0 |
| 有真实页面观察记录；`probe:page` 可用；页面只读、不放假按钮 | pass | 隔离 harness + 临时 Chrome profile；深色 1440×1000 截图；证据抽屉无「打开原文」；视觉/可用性边界见下 |
| 界面变化按 01 追加设计演进，旧记录未覆盖 | pass | [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md) 01 实现记录与三张截图；旧记录保留 |
| 关闭与进度同变更更新；阶段一计划同步 | pass | 活跃/归档索引、ROADMAP、阶段一计划同步；本卡 `git mv` 归档 |
| 更新 ARCHITECTURE 首页 UI 说明 | pass | ARCHITECTURE 新增「首页界面（01）」并更新 DSH 维度表 |

**验证命令：** `node --test tests/client/view-render.test.ts`（10/10）、`node --test tests/client/client-module.test.ts`（3/3）、`pnpm test`（66/66）、`pnpm verify`、`pnpm check`、`pnpm probe:harness`、`PAGE_SMOKE_SCREENSHOT_DIR=… pnpm probe:page` 均 exit 0。

审查：通过 — 自审（2026-12-17；范围：入口链、Host 响应新增 `demo` 字段、页面状态与只读边界、数据目录只在数据与口径、与 02/03/08 的边界）。

**未验证边界：** 浅色主题、窄屏、真实键盘/焦点与真人可用性测试；真实业务数据、真实模型会话；无数据/缺表/刷新失败的真实浏览器逐项操作（当前由组件测试覆盖）。`probe:page` 只证明隔离 harness 下页面与关键交互能渲染，不等于视觉或业务验收。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/index.ts",
    "packages/dsh-deals-butler/src/host/index.ts",
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "tools/harness.ts",
    "probes/page-smoke.ts",
    "tests/client/view-render.test.ts",
    "tests/client/client-module.test.ts",
    "tests/engine/home.test.ts",
    "tests/engine/overview.test.ts",
    "tests/host/host-route.test.ts",
    "tests/tools/harness.test.ts",
    "docs/design/DATA-CONTRACT.md",
    "docs/design/ARCHITECTURE.md",
    "docs/operations/OPERATIONS.md",
    "docs/verification/VERIFICATION.md",
    "packages/dsh-deals-butler/README.md",
    "tools/README.md",
    "probes/README.md",
    "tests/README.md",
    "_backlog/_archived/research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md",
    "_backlog/_archived/research/ux-ui-v1-prototype/README.md",
    "_backlog/_archived/research/ux-ui-v1-prototype/screenshots/01-home.png",
    "_backlog/_archived/research/ux-ui-v1-prototype/screenshots/01-data-drawer.png",
    "_backlog/_archived/research/ux-ui-v1-prototype/screenshots/01-risk-evidence.png"
  ],
  "criteria": [
    { "criterion": "用户要求按第一轮 01 方向执行", "result": "pass", "evidence": "用户 2026-12-17 指令；round-one.html 01 方向" },
    { "criterion": "真实客户端出现三问、展开、证据抽屉、数据与口径、无数据状态、演示标记", "result": "pass", "evidence": "pnpm probe:page 断言首屏三问、演示横幅、数据抽屉、风险展开与证据抽屉；组件测试覆盖空态/缺表/刷新失败/多报价" },
    { "criterion": "纯视图与组件测试覆盖新增状态；pnpm test、pnpm verify 绿", "result": "pass", "evidence": "view-render 10/10、client-module 3/3、pnpm test 66/66、pnpm check exit 0" },
    { "criterion": "有真实页面观察记录；页面只读、不放假按钮", "result": "pass", "evidence": "PAGE_SMOKE_SCREENSHOT_DIR=... pnpm probe:page exit 0；三张隔离 harness 深色 1440×1000 截图；证据抽屉无打开原文按钮" },
    { "criterion": "界面变化按 01 追加到设计演进，旧记录未覆盖", "result": "pass", "evidence": "2026-12-17-ux-ui-design-evolution.md 01 实现记录与 screenshots/01-*.png" },
    { "criterion": "关闭与进度同变更更新；阶段一计划同步", "result": "pass", "evidence": "活跃/归档索引、ROADMAP、阶段一计划与本卡归档同变更" },
    { "criterion": "更新 ARCHITECTURE 的首页 UI 说明并保留设计记录 01 条目", "result": "pass", "evidence": "ARCHITECTURE 新增首页界面（01）并更新 DSH 维度表" }
  ],
  "gates": [
    { "command": "node --test tests/client/view-render.test.ts", "exit": 0 },
    { "command": "node --test tests/client/client-module.test.ts", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "PAGE_SMOKE_SCREENSHOT_DIR=_backlog/_archived/research/ux-ui-v1-prototype/screenshots pnpm probe:page", "exit": 0 }
  ],
  "unverified": [
    "浅色主题的真实页面",
    "窄屏布局与真实键盘/焦点",
    "真人可用性与视觉走查",
    "真实业务数据与真实模型会话",
    "无数据、缺表、刷新失败状态的真实浏览器逐项操作"
  ]
}
```

## 关闭条件

本卡范围在真实插件中实现并通过验收；首页信任项的调整去向有记录；与 02/03/08 的边界没有未说明的交叉。若用户否掉第一轮设计或阶段一范围变化，本卡按新方向改写或叫停，不把「原型已具备」当成「已实现」。
