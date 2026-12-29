---
status: 已定性
opened: 2026-12-29
---

# 全界面体验与低级缺陷体检：六层扫描法、红框剔除与全局 Mouse Over 提示升级

> 状态：已定性 ｜ 问题：如何系统走遍生意管家全部界面（含交互后瞬态、浮层、右栏、暗色、英文、窄屏/移动端与冷启动/脏数据边界），将 UI 表象升维为 UX 根因并沉淀可直接驱动施工的修复蓝图（含红框剔除、消失图标、Mouse Over 缺失、布局裁切、对比度失守与工程黑话清零）？ ｜ 消费者：[全界面 UX/UI 体检收口](../../settled_issues/2026-12-29-full-ui-ux-polish-and-guards.md) ｜ 产出的卡：[2026-12-29-full-ui-ux-polish-and-guards.md](../../settled_issues/2026-12-29-full-ui-ux-polish-and-guards.md) ｜ 结论：4 波 18 项（FIX-01–FIX-18）全部落地并经 43 屏复拍与全量门禁验证 ｜ 归档：2026-12-29

一句话总判断：**当前自动化门禁全绿却仍存在一批肉眼一秒穿帮的低级 UI/UX 缺陷**——根因不在缺少单测，而在于门禁只查初始静态 DOM、抽样 3 个对比度选择器、未检未知 `Icon` 名称、未覆盖浮层/瞬态/右栏全宽裁切与老板视角文案/金额一致性；本次用「六层全界面扫描法」实测 37 个客户端文件 + 35 张真机无重复截图，共确认 **5 项 P0**、**12 类 P1** 与 **6 类 P2** 问题，已升维归纳为 **6 大 UX 根因** 与 **4 波 18 项（`FIX-01`–`FIX-18`）可直接驱动施工的修复蓝图**（本轮只立研取证，零生产代码改动）。

## 导读

| 你想看什么 | 直达位置 |
|---|---|
| **直接按图施工：6 大 UX 根因与 4 波 `FIX-01`–`FIX-18` 修复蓝图** | [2026-12-29-ux-and-ui-remediation-plan.md](2026-12-29-ux-and-ui-remediation-plan.md) |
| 为什么现有门禁全绿仍漏低级 UI 错 | [§一 为什么现有门禁全绿仍漏低级 UI 错](2026-12-29-full-ui-scan-methodology-and-findings.md#一为什么现有门禁全绿仍漏低级-ui-错) |
| 六层全界面扫描方法论与完整度/局限说明 | [§二 六层全界面扫描方法论与本次覆盖边界](2026-12-29-full-ui-scan-methodology-and-findings.md#二六层全界面扫描方法论与本次覆盖边界) |
| 红框太阳按钮剔除、刷新消失图标与统一 Mouse Over Tooltip 方案 | [§三 红框控件剔除刷新消失图标与全局-mouse-over-体系](2026-12-29-full-ui-scan-methodology-and-findings.md#三红框控件剔除刷新消失图标与全局-mouse-over-体系) |
| 35 张实机截图覆盖矩阵与 P0 / P1 / P2 实证缺陷台账 | [§四 全界面覆盖矩阵与分级缺陷台账](2026-12-29-full-ui-scan-methodology-and-findings.md#四全界面覆盖矩阵与分级缺陷台账) |
| 三波收口路线与永久 L1/L2 防回归门禁（待拍板） | [§五 三波收口路线与永久-l1l2-门禁建议待拍板](2026-12-29-full-ui-scan-methodology-and-findings.md#五三波收口路线与永久-l1l2-门禁建议待拍板) |

## 材料

| 文件 / 资产 | 作用 | 日期 |
|---|---|---|
| [2026-12-29-ux-and-ui-remediation-plan.md](2026-12-29-ux-and-ui-remediation-plan.md) | **可执行施工蓝图**：6 大 UX 根因升维诊断、4 波 `FIX-01`–`FIX-18` 逐项规格/文件行号/红绿判据、4 个待拍板 UX 取舍与执行闭环协议 | 2026-12-29 |
| [2026-12-29-full-ui-scan-methodology-and-findings.md](2026-12-29-full-ui-scan-methodology-and-findings.md) | 完整扫描报告：7 类门禁盲区、六层扫描法、红框/Tooltip 设计、35 图覆盖矩阵与带精确 `file:line` 和截图锚点的 P0/P1/P2 实证台账 | 2026-12-29 |
| [screenshots/](screenshots/) | 35 张无重复真机无头 Chrome 实拍截图（覆盖 `v8-demo` 亮/暗双主题、1440/1024/390 三档视口、冷启动、不完美现实、英文模式及交互瞬态） | 2026-12-29 |

## 调研边界

- **验证面**：仓库 37 个 `packages/dsh-deals-butler/src/client/` 源文件静态 AST/CSS/图标/Tooltip/术语扫描 + 隔离 DSH harness（`v8-demo` / `v8-empty` / `v8-imperfect-reality`，`zh` 与 `en`，`1440×900` / `1024×700` / `390×844`，亮/暗双主题）真机无头 Chrome CDP 扫描与 35 张截图逐图目视复核。
- **诚实未覆盖项**：6 个原计划镜头未拍成——`21`–`24`（右栏资料/证据分屏/引导/沙盒）因 P0 右栏横向爆出 `1440px` 视口导致真实点击被拒；`19`（空白 Hero 预检条）与 `26`（智能路由弹窗）超时未捕获；`exploring`/`active` 阶段抽屉分支（`v8-toggle-qualify-btn`/`v8-toggle-collections-btn`）未拍。详见正文 §二。
- **本轮约束**：只立研取证、不改生产代码；未修改 `presets/deals.patch.yml` 或任何全局 `~/.dsh` 配置。
