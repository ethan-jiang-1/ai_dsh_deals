---
status: 已结
opened: 2026-12-17
---

# L0：直接读取老板现有的 Excel 工作簿

> 立卡：2026-12-17 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [L0 xlsx 读取器边界](../../../notes/implemented/architecture/2026-12-17-xlsx-reader-boundary.md) · [DATA-CONTRACT](../../../docs/design/DATA-CONTRACT.md#同名-xlsx-工作簿) · [EVIDENCE](../../../docs/design/EVIDENCE.md)

**问题与期望结果：** 零录入原则要求助手读老板已经有的 Excel，而不是让任何人再填表。V0.1 脚手架的 L0 数据合同目前是 CSV 导出：商机表、合同、回款计划等需要先由人另存为 CSV 才能读。这是过渡缺口；真实上线时应能直接把 `.xlsx` 当作数据源。
**当前情况：** CSV 解析、表头映射、行号证据与原始资料摘录校验已在计划中；XLSX 尚未实现。老板的真实文件可能出现多工作表、合并单元格、公式、日期格式、金额列格式与隐藏行，这些都会影响证据定位。
**未决问题：** 真实第一个工作簿长什么样？允许多工作表、合并表头与公式缓存吗？owner 2026-12-17 已决定：V0.1 不引入外部 XLSX 库，采用受限自写读取器（Node 内置 ZIP/XML）；只读缓存值，公式/合并/隐藏行等按支持矩阵报「读不到」，不静默导出/猜测。仍待真实工作簿样例、支持矩阵与不可读情形。
**决策（2026-12-17 owner 授权范围内）：** 每张表可用同名 `.xlsx`（工作表名取表名；单表回退）；`.xlsx` 优先于 CSV，CSV 兼容入口在跳过清单里说明；存在但不可读的 xlsx 不回退 CSV。采用受限自写 ZIP/XML 读取器，只读缓存值；支持矩阵与拒绝条件见 DATA-CONTRACT；表格证据增加 `format/sheet/row/columns`，03 原文路由读取原表行；数据与口径显示工作簿/工作表、警告与跳过原因。真实老板工作簿未提供，样例为合成夹具；共享多表工作簿不支持。
**下一步：** 真实老板样例仍待提供；拿到后按支持矩阵逐项核对。当前按合成夹具验证并在未验证边界中记录，CSV 导出保留为兼容入口。外部依赖约束见 [AGENTS.md](../../../AGENTS.md) 与 [engine AGENTS](../../../packages/dsh-deals-butler/src/engine/AGENTS.md)。

**界面记录：** 本卡的界面变化按序号 04 追加到 [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 数字走代码见 [数字由代码计算](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)；当前数据入口为 CSV 与同名受限 xlsx，决定见 [L0 xlsx 读取器边界](../../../notes/implemented/architecture/2026-12-17-xlsx-reader-boundary.md)；运行时零外部依赖是硬约束，owner 2026-12-17 已据此决定自写受限读取器。
- **相关：** [数据合同](../../../docs/design/DATA-CONTRACT.md#同名-xlsx-工作簿) · [证据规则](../../../docs/design/EVIDENCE.md) · [触发条件](../../triggers.md)

## 方案与取舍

- **按表文件、同名工作表读取。** 每张合同表对应同名 `.xlsx`（如 `销售/商机表.xlsx` 的工作表 `商机表`）；只有一张工作表时回退到该表。一个工作簿放多张合同表的布局不支持，真实样例若如此另开卡扩展。
- **xlsx 优先，CSV 兼容。** `.xlsx` 与 `.csv` 同时存在时读 `.xlsx`，CSV 进跳过清单并说明未使用；`.xlsx` 存在但不可读时整表跳过，不静默回退到可能更旧的 CSV。
- **自写受限读取器。** 只用 Node 内置 `zlib` 和路径模块；读 sharedStrings/inline 字符串、数字、布尔、公式缓存值、常见日期/百分比数字格式；表头必须在第 1 行。合并单元格、隐藏行列/表、加密、ZIP64、1904 日期系统、公式无缓存、错误值等整表跳过并给原因。
- **证据坐标与原文。** xlsx 表格证据带 `format/locator(sheet+row)/columns`；03 的原文路由按原表行读取，不另开文件 API。
- **界面只做补充。** 数据与口径显示工作簿名、工作表名、读取警告与跳过原因；证据抽屉保留 kind/定位与列；不重做版面。
- **验证边界。** 没有老板真实工作簿；用内存夹具覆盖类型/失败类，并将演示 CSV 转成 xlsx 验证同一三问结果与 xlsx 证据；真实样例未验证。

## 验收标准

- L0 每张表能读同名 `.xlsx`；xlsx 与 CSV 都存在时读 xlsx、CSV 进入跳过原因；xlsx 存在但不可读时整表跳过且不回退 CSV。
- 读取器只用 Node 内置模块；支持矩阵与不可读情形写入 DATA-CONTRACT；合并单元格、隐藏行列/表、加密、ZIP64、1904、错误值、公式无缓存、表头缺失/重复等都有明确跳过原因。
- xlsx 表格证据带 `sheet/row/columns` 与工作表定位；03 的原文路由能返回 xlsx 表格原行；数据与口径显示工作簿/工作表与告警/跳过原因。
- 合成夹具测试覆盖类型、失败类、CSV 优先级与演示数据 xlsx 等价三问；`pnpm check`、`pnpm probe:harness`、`pnpm probe:page`（含 xlsx 数据目录截图）通过。
- 04 界面变化追加到 [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)；DATA-CONTRACT/EVIDENCE/ARCHITECTURE/OPERATIONS/README 与 Agent Note 同步。
- 没有新增写入面、对外动作或运行时外部依赖；真实工作簿/共享多表工作簿/支持矩阵之外特性记录为未验证或不支持。

## 落地记录

**开工：** 2026-12-17（01/02/03 已交付）。范围：受限 xlsx 读取器、表加载优先/兼容、xlsx 证据坐标、03 原文路由与数据与口径显示；不动 05 的远程来源、07 的指标，不引入外部依赖。

**红：**
- pre-04 HEAD worktree：只放 `销售/目标.xlsx` 时，旧 `loadTable` 返回 `status: missing` 而不是 `read`（1 项失败）；证明新行为测试能挡住旧实现。
- UI 显示：先加 DataDrawer 的工作簿/工作表断言与 EvidenceDrawer 的 `columns` 断言，在改 client `sourceLabel`/列显示前两项失败；恢复显示后 12/12 通过。

**变更：** 新增 `src/engine/xlsx.ts`（ZIP/XML、类型/日期/百分比/公式缓存、支持矩阵拒绝），`data.ts` 增加 xlsx 优先/CSV 兼容与来源跳过、`table-specs.ts` 增加 xlsx 路径/工作表名辅助、`evidence.ts`/`evidence-view.ts` 增加 xlsx 证据坐标与原表行读取、`scan.ts`/`render.ts` 与 client 显示工作表/列/告警；`probes/page-smoke.ts` 支持 `PAGE_SMOKE_DATA_DIR`；新增 `tests/engine/xlsx.test.ts` 与 `tests/helpers/xlsx.ts`，客户端断言同步；DATA-CONTRACT/EVIDENCE/ARCHITECTURE/OPERATIONS/README/engine AGENTS 与 Agent Note 同步；xlsx 演示数据的真实页面数据与口径截图见 [04-xlsx-data-drawer.png](../research/ux-ui-v1-prototype/screenshots/04-xlsx-data-drawer.png)。

**逐条验收：**
| 验收标准 | 结果 | 证据 |
|---|---|---|
| xlsx 可作 L0 源；xlsx 优先、CSV 跳过、不可读不回退 | pass | `tests/engine/xlsx.test.ts` 的优先级/坏 xlsx/演示数据同结果测试；`loadTable`/`runScan` 断言 |
| 只用 Node 内置；支持矩阵与拒绝条件明确 | pass | `src/engine/xlsx.ts` 无外部 import；`tests/engine/xlsx.test.ts` 覆盖合并/隐藏/ZIP/1904/错误值/公式无缓存/表头缺失；DATA-CONTRACT 支持矩阵 |
| 证据带 sheet/row/columns；03 路由可读 xlsx 原行；UI 显示工作簿/工作表 | pass | xlsx 测试断言 `format/sheet/columns` 与 `readOriginalEvidence`；client 测试；[04-xlsx-data-drawer.png](../research/ux-ui-v1-prototype/screenshots/04-xlsx-data-drawer.png) |
| 合成夹具/演示等价/xlsx 页面探针通过 | pass | `pnpm test` 78/78；`PAGE_SMOKE_DATA_DIR=<xlsx demo> pnpm probe:page` exit 0；截图见上 |
| UI 记录/文档/Note 同步 | pass | [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md) 04 实现记录；[xlsx Note](../../../notes/implemented/architecture/2026-12-17-xlsx-reader-boundary.md)；DATA-CONTRACT/EVIDENCE/ARCHITECTURE/OPERATIONS 更新 |
| 无写入/对外动作/运行时外部依赖；边界记录 | pass | 读取器只用 Node 内置；无新写入面；真实工作簿与共享多表工作簿列入未验证/不支持 |

**验证命令：** `node --test tests/engine/xlsx.test.ts`、`node --test tests/client/view-render.test.ts`、`pnpm test`（78/78）、`pnpm check`、`pnpm probe:harness`、`pnpm probe:page`（CSV demo 与 xlsx demo 数据目录）均 exit 0。

审查：通过 — 自审（2026-12-17；范围：xlsx 路径/工作表选择、ZIP/XML 安全限制、不支持的拒绝条件、CSV 兼容、证据坐标与原文路由、无外部依赖与只读边界）。

**未验证边界：** 老板真实工作簿；共享多表工作簿布局；支持矩阵之外的 Excel 特性；浅色/窄屏/键盘焦点/真人可用性；真实模型会话；真实页面未逐项点击 xlsx 表格证据的原文预览（引擎/宿主测试覆盖 xlsx 行读取，页面数据与口径截图覆盖显示）。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/xlsx.ts",
    "packages/dsh-deals-butler/src/engine/data.ts",
    "packages/dsh-deals-butler/src/engine/table-specs.ts",
    "packages/dsh-deals-butler/src/engine/evidence.ts",
    "packages/dsh-deals-butler/src/engine/evidence-view.ts",
    "packages/dsh-deals-butler/src/engine/scan.ts",
    "packages/dsh-deals-butler/src/tools/render.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "probes/page-smoke.ts",
    "tests/engine/xlsx.test.ts",
    "tests/helpers/xlsx.ts",
    "tests/client/view-render.test.ts",
    "docs/design/DATA-CONTRACT.md",
    "docs/design/EVIDENCE.md",
    "docs/design/ARCHITECTURE.md",
    "docs/operations/OPERATIONS.md",
    "docs/product/ROADMAP.md",
    "README.md",
    "packages/dsh-deals-butler/README.md",
    "packages/dsh-deals-butler/src/engine/AGENTS.md",
    "probes/README.md",
    "notes/implemented/architecture/2026-12-17-xlsx-reader-boundary.md",
    "_backlog/_archived/research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md",
    "_backlog/_archived/research/ux-ui-v1-prototype/README.md",
    "_backlog/_archived/research/ux-ui-v1-prototype/screenshots/04-xlsx-data-drawer.png"
  ],
  "criteria": [
    { "criterion": "xlsx 可作 L0 源；xlsx 优先、CSV 跳过、不可读不回退", "result": "pass", "evidence": "tests/engine/xlsx.test.ts 优先级/坏 xlsx/演示数据同结果测试；loadTable/runScan 断言" },
    { "criterion": "只用 Node 内置；支持矩阵与拒绝条件明确", "result": "pass", "evidence": "src/engine/xlsx.ts 无外部 import；xlsx 测试覆盖合并/隐藏/ZIP/1904/错误值/公式无缓存/表头缺失；DATA-CONTRACT 支持矩阵" },
    { "criterion": "证据带 sheet/row/columns；03 路由可读 xlsx 原行；UI 显示工作簿/工作表", "result": "pass", "evidence": "xlsx 测试断言 format/sheet/columns 与 readOriginalEvidence；client 测试；04-xlsx-data-drawer.png" },
    { "criterion": "合成夹具/演示等价/xlsx 页面探针通过", "result": "pass", "evidence": "pnpm test 78/78；PAGE_SMOKE_DATA_DIR=<xlsx demo> pnpm probe:page exit 0" },
    { "criterion": "UI 记录/文档/Note 同步", "result": "pass", "evidence": "UI/UX 设计演进 04 实现记录；xlsx Note；DATA-CONTRACT/EVIDENCE/ARCHITECTURE/OPERATIONS 更新" },
    { "criterion": "无写入/对外动作/运行时外部依赖；边界记录", "result": "pass", "evidence": "读取器只用 Node 内置；无新写入面；真实工作簿与共享多表工作簿列入未验证/不支持" }
  ],
  "gates": [
    { "command": "node --test tests/engine/xlsx.test.ts", "exit": 0 },
    { "command": "node --test tests/client/view-render.test.ts", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "PAGE_SMOKE_DATA_DIR=<xlsx demo> PAGE_SMOKE_SCREENSHOT_DIR=/tmp/deals-xlsx-shots pnpm probe:page", "exit": 0 }
  ],
  "unverified": [
    "老板真实工作簿",
    "共享多表工作簿布局与支持矩阵之外的 Excel 特性",
    "浅色主题、窄屏、真实键盘焦点与真人可用性",
    "真实业务数据与真实模型会话",
    "真实页面中逐项点击 xlsx 表格证据的原文预览"
  ]
}
```

## 关闭条件

xlsx 读取器、优先级/兼容、证据坐标、03 原文路由与 UI 显示完成；支持矩阵、测试、文档与 Agent Note 同步；真实工作簿/共享多表等边界记录为未验证/不支持；没有未说明的 05/07 交叉。
