# V7.1 业务规则、联审严密感与会签体验 · 单文件离线 HTML 底站

> 所属研究题：[v7-workflow-rigor-and-audit-ux](../README.md) · 主文档：[2026-12-24-v7-workflow-rigor-and-audit-ux.md](../2026-12-24-v7-workflow-rigor-and-audit-ux.md)

## 直接打开（零网络、零依赖、改前交互评审稿）

直接用浏览器双击或打开：

- [workflow-audit-desk-v7.html](workflow-audit-desk-v7.html)

顶部显性标注 `方案预览稿 · 改前评审`，数据与算账结果直连本仓 **7 个真实零依赖生产引擎**（`deal-economics-core.ts`、`quote-core.ts`、`declarative-eval.ts`、`workflow-gate-core.ts` 等）、**全部 7 类生意蓝图（01–06b）**、**4 条轻流程 + 2 条多角色 v2 流程**、**6 份真实角色卡**与 **7 笔真实标杆单据**。

## 这次 V7.1 重点改了什么（直接回应「找不到 6 类生意、点不开细节、像纯只读」）

1. **一级导航归位（不再深埋 3 层）**：
   - 打开即见左栏「去哪看东西 · 3 大工作区」与顶部三切换：**`6 类生意与规程`（默认直达）** / **`对话内会签单`** / **`决策研判台`**；
   - 左栏底部用**双边界护栏卡**彻底拆清：`🔒 业务账本：严格只读` vs `✏️ 审单规矩：按类可定制`。
2. **6+1 类生意全部丰满、每一关都点得开**：
   - `02 设备分销`、`06a 混合拆包大单`：点击任意岗位卡片，右侧「关卡与规则详情」实时展开真实岗位必核清单、铁律禁令、只读边界、进门检录与出门签收（标清 🔒 硬底线 vs ⚖️ 企业可调）；
   - `01 / 03 / 04 / 05 / 06b`：展示真实 5 阶段全生命周期流程轨，点击任意亮起卡片可查看真实步骤与避坑清单（其中 `05 定制生产` 点击 MOQ 扫盘卡即现场运行真实 4 档 40%/70%/100%/130% 压力扫盘表）。
3. **「定制本类规矩」全 7 类可用 + 0ms 标杆单实算联动**：
   - 拖动任意阈值滑块（如把 `05 定制生产` 的毛利率底线拉高到 30%），实时通过真引擎重算本类标杆单结论（`有条件接 → 不能接`）；
   - `02` / `06a` 支持切换可调流程策略（如缺授权书必报老板拍板、账期差上限、启用/跳过实施运维岗），同时把 🔒 公司硬底线置灰锁死并说明理由；
   - 提供「模拟保存并生效（V7 建议页面直存方案预览）」与「导出配置包给管理员（实时生成真实 `*.override.json`）」。

## 重建与 Headless Chrome 实测

```bash
node _backlog/research/v7-workflow-rigor-and-audit-ux/prototype/build.ts
node _backlog/research/v7-workflow-rigor-and-audit-ux/prototype/check/e2e.ts
```

## 参考截图清单（[screenshots/](screenshots/)）

| 截图 | 验证场景 |
|---|---|
| `01-home-6-archetypes-flow-inspector.png` | 默认首屏：一级导航 + 6+1 生意总图 + 06a 多岗并行流程 + 右侧可点开岗位详情抽屉 |
| `02-archetype-05-mfg-moq-sweep.png` | 05 定制生产：真实 5 阶段流程轨 + 右侧真引擎 4 档 MOQ 提货压力扫盘表 |
| `04-archetype-02-trade-customizer.png` | 02 设备分销：定制本类规矩（阈值滑块 + 标杆单实时对照 + 流程可调策略 + 保存预览） |
| `04b-archetype-01-formula.png` | 01 定制交付：算账公式、必谈红线条款与标杆单实时核算卡片 |
| `05-chat-composite-flip-lock.png` | 对话内会签单（滨海港混合大单 `DEAL-COMP-601` 翻锁纠偏与三段式打回复盘） |
| `06-chat-epc-rebate-escalate.png` | 对话内会签单（华东医院 `DEAL-EPC-204` 返点翻锁 + 红线待老板拍板） |
| `07-chat-live-replay.png` | 事中实时态回放：骨架先显 + 当前关口脉冲点亮 |
| `08-desk-dossier-and-live-canvas.png` | V7 决策研判台：反自欺对比带 + 实时纯公式谈判试算 |
| `09-narrow-390px-charter.png` | 390px 窄屏响应式布局：零横向溢出 |
| `10-dark-en-charter-flow.png` | 暗色模式 + 英文（EN）全界面：验证 0 中文泄露与对比度 |
