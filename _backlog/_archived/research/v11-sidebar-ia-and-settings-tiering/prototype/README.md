# V11 离线可交互 UX 原型体验说明

直接用浏览器打开 [v11-ux-prototype.html](v11-ux-prototype.html)（零外链、严格 CSP、直连 `deals-workspace/生意管家/` 真实演示快照与 `quote-core.ts` BigInt 算账引擎）。

## 顶部对照栏玩法

1. **4 套方案一键切换**：
   - `方案 A · 左栏 4 项（推荐）`：红框放 `眼前生意 / 资料账本 20 / 生意规矩 / 接入与高级`，彻底取消蓝框一级 Tab。
   - `方案 B · 顶 3 + 底高级`：红框只留 3 个业务项，把低频 `系统接入与高级` 沉到左下角紧贴 `设置`。
   - `方案 C · 设内左目录`：红框 3 项（把高频 `资料账本` 提出来），`管家设置` 内部改用「业务调教 / 外部资料接入 / 高级运维 (IT)」两栏分组目录。
   - `V10 现状对照`：还原截图里的左栏 2 项 + 3 层 Tab + 5 张灰卡片压住已读账本清单，方便一秒对照高下。
2. **Minke LOGO & 品牌对比墙**：点击顶栏 `Minke LOGO 对比墙`，同屏对比 **L1 极简线条小须鲸 / L2 蓝青几何徽章 / L3 M×鲸尾图腾** 在暗/亮背景及 `16 / 24 / 36 / 64px` 下的实效，并可一键切换侧栏品牌展示方式（`Minke 生意管家` / `Minke + 副标` / 仅换图标）与方案 A 命名微调（`资料账本 · 接入与高级` ⇄ `我的资料 · 系统接入`）。
3. **场景切换**：`本机目录（默认）` ⇄ `混合云端 + 告警`（体验 `sidebar.panellist.trailing` 告警点、已连云端源置顶同步、IT 隔离横幅重锁）。
3. **侧栏收起测试**：`244px 展开` ⇄ `56px 窄轨`（验证多入口在窄轨下的图标与角标效果）。
4. **暗色 ⇄ 亮色**：默认暗色贴合当前实机截图，可一键切亮色复核对比度。

## 重新构建与 CDP 校验

```bash
node _backlog/research/v11-sidebar-ia-and-settings-tiering/prototype/build.ts
node _backlog/research/v11-sidebar-ia-and-settings-tiering/prototype/check/e2e.ts
```
