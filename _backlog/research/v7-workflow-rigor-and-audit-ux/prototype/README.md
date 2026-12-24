# V7 联审严密感与会签体验 · 单文件离线 HTML 底站

> 所属研究题：[v7-workflow-rigor-and-audit-ux](../README.md) · 主文档：[2026-12-24-v7-workflow-rigor-and-audit-ux.md](../2026-12-24-v7-workflow-rigor-and-audit-ux.md)

## 直接打开（零网络、零依赖）

浏览器直接打开 [workflow-audit-desk-v7.html](workflow-audit-desk-v7.html) 即可完整体验 V7 三大视图、5 类真实联审场景、逐关实时回放、反自欺账面/实锁对比、实时纯公式试算杠杆、右栏原件高亮与双视角配置台。

## 重建与 Headless Chrome CDP 自动化验证

```bash
node _backlog/research/v7-workflow-rigor-and-audit-ux/prototype/build.ts
node _backlog/research/v7-workflow-rigor-and-audit-ux/prototype/check/e2e.ts
```

## 真实引擎接线（零影子算账）

本底站构建时直接编译打包本仓 **7 个零依赖生产引擎**：
- `packages/dsh-deals-butler/src/engine/risks.ts`
- `packages/dsh-deals-butler/src/engine/rules-core.ts`
- `packages/dsh-deals-butler/src/engine/quote-core.ts`
- `packages/dsh-deals-butler/src/engine/deal-finance-core.ts`
- `packages/dsh-deals-butler/src/engine/deal-economics-core.ts`
- `packages/dsh-deals-butler/src/engine/declarative-eval.ts`
- `packages/dsh-deals-butler/src/engine/workflow-gate-core.ts`

并实时提取真实 `06a-composite` / `02-trade-epc` 的 `workflow.json`、角色卡、标杆单据（`DEAL-COMP-601`、`DEAL-EPC-204`）与 `deals-workspace/生意管家/` 原始资料。

## 参考截图目录（`screenshots/`）

| 截图 | 场景与验证焦点 |
|---|---|
| `01-chat-composite-flip-lock.png` | 对话内联审会签单：滨海港混合大单 3 轮 4 岗并行核查、打回重查三段式复盘、反自欺对比带与右栏原件高亮 |
| `02-chat-epc-rebate-escalate.png` | 华东医院 CT 设备单：口头 3.5% 返点无原件翻回保守底线（「有条件接」→「不能接」立避虚高 37.88 万）+ 缺授权书红线待拍板 |
| `03-chat-live-replay.png` | 事中实时运行态：铺开预设关卡骨架并实时点亮当前核查与打回重查中的节点 |
| `04-chat-missing-clarify.png` | 缺关键参数（上下游账期）：第 2 关入口自动拦停并呈现 2 条清晰补料清单（0 瞎猜） |
| `05-chat-branch-skip.png` | 纯硬件打包单：按单型结构自动跳过无关的实施运维关（虚线说明卡） |
| `06-desk-dossier-and-live-canvas.png` | V7 决策研判台上半屏：联审卷宗、反自欺对比带、红线拍板动作与三段式打回复盘 |
| `06b-desk-live-negotiation-canvas.png` | V7 决策研判台下半屏：核验实锁财务画布（模拟补签书面返点函后 0ms 纯公式重算：59.63 万 不能接 → 97.5 万 有条件接） |
| `07-charter-blueprint-boss-view.png` | 审单规程蓝图（Tab 3 老板视角）：6+1 单型、横向关卡图、🔒 硬底线 vs ⚖️ 企业可调规则试调 |
| `08-narrow-390px-responsive.png` | 390px 窄屏响应式布局：纵向会签时间轴、单栏对比带、零横向溢出 |
| `09-dark-en-zero-cjk.png` | 暗色模式 + 英文（EN）完整视图：验证 0 中文泄露与 WCAG 对比度 |
