# V7.2 前台日常审单 × 后台规程工作室 · 双模式离线 HTML 底站

> 所属研究题：[v7-workflow-rigor-and-audit-ux](../README.md) · 主文档：[2026-12-24-v7-workflow-rigor-and-audit-ux.md](../2026-12-24-v7-workflow-rigor-and-audit-ux.md)

## 直接打开（零网络、零依赖、改前交互评审稿）

- [workflow-audit-desk-v7.html](workflow-audit-desk-v7.html)

## V7.2 核心信息架构：「用」和「设」严格物理隔离

1. **前台 · 日常审单台（默认打开，老板 95% 时间停留处，0 配置噪音）**：
   - 顶栏仅保留 2 个纯粹的审单视角：**`对话会签单`** 与 **`决策研判台`**；画面上**零阈值滑块、零条款开关、零 6 类配置墙**。
   - 左栏直接展示 **6 类生意各自的在审真实单据**（`06a 混合大单`、`02 设备分销`、`05 定制生产`、`01 定制交付`、`03 订阅运维`、`04 按人月驻场`）+ 折叠的 `更多核验边界样例 (3)`，每类单子跑自己专属的审单流程；点任意一关立刻掏出本单该关的全部核验细节（含 `05 定制生产` 的 4 档 MOQ 实时扫盘表）与右侧原件高亮。
   - 仅保留两扇安静的「进后台的门」：**左下角固定入口 `⚙ 业务规矩与流程工作室`** 与 **单据角落轻链接 `调整本类规矩 ↗`**。
2. **后台 · 审单规程工作室（独立全屏设计态，深色顶栏强区分）**：
   - 切入后整屏变为深色权威顶栏 + 左上角显眼的 **`← 返回日常审单`**，彻底隐藏日常单据列表；
   - 专注做三件事：① 6+1 类生意总图与流程结构检视（每张岗位/流程卡均可点开，右侧展开职责/禁令/进出门禁与 🔒/⚖️ 锁级别）；② 算账公式与红线条款；③ 定制阈值与可调策略（0ms 标杆单实算联动 + 折叠技术抽屉导出 `*.override.json`）。
3. **前后台活联动**：在后台把 `05 定制生产` 的毛利率底线调高到 30% 后点 **`← 返回日常审单`**（或 **`回前台看此类跑单 →`**），前台回到零配置干扰的干净界面，同时 `DEAL-OEM-509` 自动按新规矩重算并翻为 `不能接`（带轻提示 `✓ 已按公司定制规矩重算`）。

## 重建与 Headless Chrome 实测

```bash
node _backlog/research/v7-workflow-rigor-and-audit-ux/prototype/build.ts
node _backlog/research/v7-workflow-rigor-and-audit-ux/prototype/check/e2e.ts
```

## 参考截图清单（[screenshots/](screenshots/)）

| 截图 | 验证场景 |
|---|---|
| `01-frontdesk-run-composite.png` | 前台日常审单首屏：0 设置噪音、6 类生意在审单据、滨海港混合大单并行会签与原件高亮 |
| `02-frontdesk-run-oem-moq.png` | 前台 05 定制生产：单关回执内嵌真引擎 4 档 MOQ 砍单压力扫盘表 |
| `03-frontdesk-run-saas-delta.png` | 前台 03 订阅 SaaS：反自欺对比带（3 年未锁 141.04 万 → 首年实锁亏损 -13.54 万） |
| `04-frontdesk-decision-desk.png` | 前台决策研判台：华东医院 CT 单卷宗 + 补签返点函实时 BigInt 试算翻盘 |
| `05-backstage-studio-flow.png` | 独立后台工作室（深色顶栏 + `← 返回日常审单`）：6+1 规程目录与右侧可点开岗位详情 |
| `06-backstage-studio-customizer.png` | 独立后台定制台：拉高 05 定制生产底线至 30%，标杆单 0ms 翻为不能接 + 保存预览 |
| `07-frontdesk-reflects-custom-rule.png` | 返回干净前台：配置控件彻底退场，05 定制生产单据按新公司规矩实时重算为不能接 |
| `08-frontdesk-live-replay.png` | 前台事中实时逐关核查回放态 |
| `09-narrow-390px-frontdesk.png` | 前台 390px 窄屏响应式布局（0 横向溢出） |
| `10-dark-en-frontdesk.png` | 暗色模式 + 英文（EN）完整前台（验证前后台 0 中文泄露） |
