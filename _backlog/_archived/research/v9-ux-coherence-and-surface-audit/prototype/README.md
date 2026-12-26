# V9 单文件离线可交互体验原型（`v9-coherence-prototype.html`）

> 所属研究题：[v9-ux-coherence-and-surface-audit](../README.md) ｜ 构建方式：零外部请求、严格 CSP、直连仓库真实 [quote-core.ts](../../../../../packages/dsh-deals-butler/src/engine/quote-core.ts) 与 `deals-workspace/生意管家/` 真实快照与原件。

## 如何打开与重建

- 直接双击打开：`v9-coherence-prototype.html`
- 重建数据与单文件 HTML：
  ```sh
  node _backlog/research/v9-ux-coherence-and-surface-audit/prototype/build.ts
  ```
- 运行无头 Chrome CDP 端到端断言（12 组全绿）并生成 12 张参考截图：
  ```sh
  node _backlog/research/v9-ux-coherence-and-surface-audit/prototype/check/e2e.ts
  ```

## 3 分钟体验路线（单锚点导航 + 老板 2 秒看懂视觉重构）

1. **左栏唯一导航 + 搜索直达**：静谧冷灰左栏统一行语法，唯一承载 `+ 新问管家` / `眼前生意` / `最近对话` / 左下唯一 `资料与规程` / `设置`；顶部 `搜索单子或页面…`（亦支持 `⌘K`）直达任意页面或 14 单；`<=720px` 自动切出底部 3 格轻导航条。
2. **首页 3 层视觉节奏 & 单层单子抽屉**：首页顶栏只留 1 处 `演示样例` 与 `仅读原表`；首屏「今日先盯这 3 件事」红/琥珀行动卡 + 3 张钱袋卡（突出 `含逾期 ¥75 万` 与 `距本季目标差 ¥850 万`）；江北机场明确标清 `商机 ¥1,200 万 / 首版报价 ¥880 万`；点开北岸医院抽屉→ 琥珀 `待敲定` 框（不标绿）、`已见拍板人 / 预算已明确`、结构化键值依据卡、单层内钻高亮原文全文。
3. **「资料与规程」主次分明**：Tab 1 突出绿色 `本机资料文件夹` 主卡（8 账表 · 10 纪要 · 2 规则快照），下方 5 个未安装办公软件收为安静紧凑清单；Tab 2 按 `8 + 10 + 2 = 20` 守恒展示中文业务名；Tab 3 直接标出 `在跑 8 单` / `在跑 2 单` 并按所选单型诚实试算（绝不错套江北机场）；Tab 4 默认干净空态。
4. **会话页、`决策研判` 利润桥与纯本单右栏**：点 `+ 新问管家` 垂直居中显示与首页 1-to-1 对齐的 3 张重点单卡；活跃会话切 `决策研判` 自动收起右栏，一屏展示真 BigInt **报价利润拆解桥** + **三条达线谈判路径对比**；打开右上唯一 `伴读台` 开关直达 `本单台账`（统一万元读数 + 条款基准线 + 中文业务文件名 + 纯本单吸底行动舱）。

## 截图索引（`screenshots/`）

- `01-home-and-dock.png` — 首页 3 层焦点（今日先盯 3 件事 + 钱袋红黄标牌 + 商机/报价区分）与冷灰单锚点左栏
- `02-drawer-beian-fixed.png` — 北岸医院抽屉（琥珀待敲定框、人话化拍板人/预算、结构化键值依据）
- `03-drawer-inline-original.png` — 单层抽屉内原地展开高亮原文全文（`← 返回单子详情`）
- `04-config-sources-honest.png` — Tab 1 资料接入（本机文件夹绿色主卡 + 紧凑安静云端扩展清单 + AI 接入桥）
- `05-config-rules-percent.png` — Tab 3 生意规矩（在跑单数标注 + 百分数编辑 + 实时 BigInt 重算 + 人话折叠高级参数）
- `06-config-advanced-clean.png` — Tab 4 AI 代配顾问干净空态（独立配置通道）
- `07-session-hero-and-menu.png` — 垂直居中「今天想先查哪一单？」（1-to-1 对齐首页 3 单）+ 不遮挡输入框的 `常用问法` 弹层
- `08-session-right-dossier-dock.png` — 活跃会话简报式 AI 回复 + 右栏 `本单台账`（统一万元 + 条款基准线 + 吸底本单动作）
- `08b-session-right-sandbox-dock.png` — 右栏 `报价试算` + 一键试算方案 + 吸底实时 BigInt 毛利/重置/填入草稿
- `08c-session-right-files-peek.png` — 右栏 `业务资料`（中文业务名 20 份，零 `AGENTS.md`）+ 原地停靠文件速览 + 唯一「引用到对话」
- `09-session-desk-cohesive.png` — `决策研判` 一屏利润拆解桥 + 三条达线谈判路径对比（自动收起右栏，零内容重影）
- `10-mobile-390-config-hub.png` — `390×844` 窄屏单行顶栏 + 2×2 Tab 零裁切 + 移动端底部 3 格轻导航条
