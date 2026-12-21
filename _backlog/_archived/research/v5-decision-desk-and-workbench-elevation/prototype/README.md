# V5 决策研判与工作台精修 · 单文件离线 HTML 底站

> 从 [V5 研究题名页](../README.md) 或 [V5 设计规格](../2026-12-21-v5-decision-desk-and-workbench-elevation.md) 进入。本原型为**零外部请求、严格 CSP 的单文件离线 HTML 底站**，直连仓库真实 `deals-workspace/生意管家` 演示快照、已验证原件与真实零依赖 `quote-core.ts` / `risks.ts` / `rules-core.ts`——无手抄假数字、无影子算术。

## 打开方式

直接用浏览器打开：[decision-desk-v5.html](decision-desk-v5.html)。

## 3 分钟走查路线

1. **决策研判（取代开发者「轨迹」）：** 默认进入活跃会话 `江北机场 (BJ-2026-1201)`，确认顶部只保留 `对话 | 决策研判`（无 `轨迹`）。在顶部评审条切换 `双侧栏（窄中栏）` 与 `宽画布`，确认 `container-type: inline-size` 与 `auto-fit` 网格在 ~460px 窄中栏下零横向溢出、KPI 不折行。
2. **报价试算与必谈条款：** 点 `江北机场 · BJ-2026-1201` 切换至报价研判，调整含税报价 / 实施人天 / 质保年限（快捷按钮 `1 / 2 / 3 / 5`，无 `58`）/ 垫资账期，观察真 `quote-core.ts` 实时重算、标尺流式图例零重叠、必谈条款 `付款节点：` 行内不竖排，点击「填入对话并切回」回填草稿。
3. **新会话与伴读台：** 切换到 `新会话与伴读台`，核对默认继承模型 `Orchestrator (Neon)` 与单枚 `快捷` 胶囊（可切换「未配置模型」态对照）；在右栏切换 `伴读工作台`、`本单台账`（含 `HT-2026-047` 回款进度与折叠「未见异常」）与 `报价谈判沙盒`。
4. **首页 / 规则与血缘 / 周报节奏与左下护照：** 切换到 `首页三问/血缘/节奏`，查看分类卡片（`经营账表 8` / `沟通纪要与原件 10` / `周快照与口径规则 2` / `跳过或未读项 0`）与周报节奏巡检要点；点击顶部「左下账本护照」核对零 `L0`/`L1` 工程术语。
5. **空目录冷启动与主题：** 切换到 `空目录冷启动` 确认零演示单号泄漏；一键切换浅色/暗色主题。

## 重建与 E2E 命令

```sh
node _backlog/research/v5-decision-desk-and-workbench-elevation/prototype/build.ts
node _backlog/research/v5-decision-desk-and-workbench-elevation/prototype/check/e2e.ts
```

## 参考截图

位于 [screenshots/](screenshots/)（共 8 张）：
- [01-desk-overview-narrow.png](screenshots/01-desk-overview-narrow.png) — 决策研判总览（双侧栏窄中栏、零溢出）
- [02-desk-overview-wide.png](screenshots/02-desk-overview-wide.png) — 决策研判总览（宽画布、浅色）
- [03-desk-quote-sandbox-narrow.png](screenshots/03-desk-quote-sandbox-narrow.png) — 报价研判 + 真 `quote-core.ts` 标尺与必谈条款（窄中栏零重叠）
- [04-desk-dark-theme.png](screenshots/04-desk-dark-theme.png) — 决策研判暗色主题与原件证据侧栏
- [05-new-session-and-guide.png](screenshots/05-new-session-and-guide.png) — 新会话 Hero（`Orchestrator (Neon)` + `快捷`）与伴读工作台
- [06-rightbar-dossier-collection.png](screenshots/06-rightbar-dossier-collection.png) — 右栏本单台账（`HT-2026-047` 回款进度）
- [07-home-lineage-and-passport.png](screenshots/07-home-lineage-and-passport.png) — 规则与血缘分类卡片 + 左下信任护照（零 `L0`/`L1`）
- [08-coldstart-empty.png](screenshots/08-coldstart-empty.png) — 空目录冷启动（零演示泄漏）
