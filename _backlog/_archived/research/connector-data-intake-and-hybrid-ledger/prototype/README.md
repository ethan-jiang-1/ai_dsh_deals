# 两类界面 · 三层导流与双视角配置舱 · 单文件离线可交互 UI/UX 研究原型（四轮精雕版）

> **冻结说明（2026-12-30）**：本目录为 **2026-12-21 V4 历史设计原型**，已被现行 V10 界面（`眼前生意` + `管家设置` 3 Tab + 原生 `+` 菜单）与 **MVP+（`2568bd5`）** 正式取代。因 `guard-policy.ts`（已导入 `./remote-cache-core.ts`）与 `quote-core.ts`（已拆分导入 `./i18n-codes.ts`、`./money.ts`、`./rules-core.ts`、`./schema-boundary.ts`）已模块化，历史 `build.ts` 不再随新 Base 重建。实时交互体验请改用 **`pnpm mcp:sim` + `pnpm start`**（见 [MCP-SIMULATOR-PLAYBOOK.md](../../../../../docs/operations/MCP-SIMULATOR-PLAYBOOK.md)），现行真浏览器探针为 `pnpm probe:connector`。

> 从 [研究题名页](../README.md) 或 [历史主研究文档](../2026-12-21-connector-data-intake-and-hybrid-ledger.md) 进入。本原型为**单文件离线研究原型**（零外部请求、严格 CSP），保留 `hybrid-connectors-prototype.html` 仅供历史参考。

- **可直接打开的 HTML**：[hybrid-connectors-prototype.html](hybrid-connectors-prototype.html)（454,461 字节）
- **严格 CSP**：`default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:`
- **真实代码内核（零影子算术 / 零影子防线 / 单事实源对齐 V4）**：构建时直接编译仓库真实零依赖引擎 `packages/dsh-deals-butler/src/engine/{guard-policy,quote-core,risks}.ts`，数字 100% 来自 `deals-workspace/生意管家` 真实快照（`4,000 万 / 1,150 万 / 2,000 万 / 850 万`、`BJ-2026-1201` 真实毛利 `8.86%`、逾期回款 `HT-2026-047 宁海化工 75 万`、`weekOverWeek` `1,200 万 vs 1,000 万`）及 `REAL_FILES` 真实原件。

## 3 分钟体验路线（三层导流 + 双视角配置舱）

1. **第 1 层 · 安静的老板驾驶舱（默认，零黑话硬门禁）**：V4 级大号数字卡片（`8.86% 江北机场` / `900 万 岚山港` / `75 万 宁海化工`），零重复上方 KPI、零技术黑话；首次轻问 **1 句真实数字核对**（`1200 是 1,200 万元对吗？`）；点「看原文」自动收起浮层，江北机场支持 `会议与报价原文 | 口径对比` 双页签。
2. **第 2 层 · 第一类界面「常用资料接入」（3×2 对称网格）**：第 1 组本机表格文件夹支持实时挂载/取消挂载切换；第 2 组放 **5 张常见办公软件大卡**（腾讯文档、腾讯会议、企业微信、飞书、钉钉）+ **第 6 格「接其他公司系统 / 让 AI 帮我接」**，100% 老板大白话。
3. **第 3 层 · 第二类界面「双视角配置舱」（顶栏一键切换）**：
   - **视角 A · AI 代配顾问（64% 对话 + 36% 已接摘要与一键撤销）**：
     - 点 `帮我接入用友财务（只读）` → 人工点 `确认生效` → **立刻展开「首次试拉前 3 条真数验货」**（`HT-2026-041` / `HT-2026-047` / 汇总），回驾驶舱左下变成 `已连 7 处资料`，再点右侧 **`撤销此变更`** 立即回滚为 `6 处`；
     - 点 `没有接口，写份给 IT/软件商的清单` → 生成 1 页可复制只读协作单（含「别发微信密码」与「周五导出表过渡期保底」）；
     - 点底部安静的 `试测拦截效果` → 真 `detectPlaintextSecret()` 本地拦截明文密钥（零字节发往模型）；
   - **视角 B · 高级控制台（IT / 安全审计 4 舱）**：① 企业系统与 MCP（自定义 MCP + 7 大官方连接器均带五态与授权/断开按钮）；② 字段与单位映射（真实 `1,200 / 900 / 200` 干跑 + 误选「元」10,000× 红灯禁存）；③ 实体别名与跨源冲突（含待人工确认别名 `华东-临港二期攻坚群` 归入 `岚山港`，切「本地底表优先」实时联动驾驶舱变为 `1,000 万`）；④ 真 `guard-policy.ts` 防火墙与 6 项红队自测（显式区分 **`4 项真引擎拦截`** vs **`2 项策略演练`**）。
4. **边界态与主题**：顶部一键切换 `纯云端`、`授权过期`（重连企微补查升级 `已证实`）、`离线缓存`（卡片标 `09:44 缓存`，`+` 菜单保留云端源并诚实灰化）、`冷启动`（零演示客户名泄漏 + AI 轻引导），右上支持 `DSH 能力透视` 与 `浅色/暗色`。

## 重建与端到端验证命令

```sh
node _backlog/research/connector-data-intake-and-hybrid-ledger/prototype/build.ts
node _backlog/research/connector-data-intake-and-hybrid-ledger/prototype/check/e2e.ts
```

最近一次实跑输出：`e2e: ok — 16 screenshots written (0 JS errors, 0 remote requests, zero-jargon boss gate passed)`。

## 截图索引（`screenshots/`）

> 注：提交 `173cb0f` 已按 `.gitignore` 取消追踪历史研究截图 PNG（仅保留本地，不再入库），此处改用纯文件名记录以避免干净检出/CI 上出现 `backlog:verify` 断链。

| 文件 | 覆盖场景 |
|---|---|
| `screenshots/01-layer1-calm-cockpit.png` | 第 1 层安静老板驾驶舱（V4 大号真实快照卡 + 零黑话 + 1,200 万核对） |
| `screenshots/02-layer1-dock-popover.png` | 左下安静状态舱浮层（零残留 toast、零黑话） |
| `screenshots/03-layer1-evidence-drawer.png` | 「看原文」抽屉双页签（自动关浮层 + 1,200 万 vs 1,000 万口径对比） |
| `screenshots/04-layer2-common-intake.png` | 第 2 层「常用资料接入」（可交互本机挂载 + 3×2 对称网格） |
| `screenshots/05-layer3-ai-concierge-home.png` | 第 3 层视角 A：AI 代配顾问主画布（64% 对话 + 36% 摘要与撤销栈） |
| `screenshots/06-layer3-ai-yonyou-dryrun-rollback.png` | 确认生效接用友财务 + 首次试拉 3 条真数验货 + 一键撤销按钮 |
| `screenshots/07-layer3-ai-vendor-brief-and-secret.png` | 发给 IT/软件商的只读协作单 + 安静入口触发真明文密钥拦截 |
| `screenshots/08-layer3-it-console-systems.png` | 第 3 层视角 B：高级控制台页签 1（自定义 MCP + 7 大官方带交互按钮） |
| `screenshots/09-layer3-it-tab-mapping.png` | 页签 2：字段与单位映射（真实 1,200/900/200 干跑 + 误选元红灯禁存） |
| `screenshots/10-layer3-it-tab-conflicts-alias.png` | 页签 3：待确认别名并入岚山港 + 切本地底表优先联动驾驶舱 |
| `screenshots/11-layer3-it-tab-firewall-6-redteam.png` | 页签 4：真 `guard-policy.ts` 防火墙与 6 项红队（4 真引擎 + 2 策略演练） |
| `screenshots/12-layer3-add-mcp-secret-guard.png` | 添加 MCP 弹窗触发真 `detectPlaintextSecret()` 拦截 |
| `screenshots/13-degraded-gap-reconnected.png` | 返回驾驶舱：企微过期补查升级「已证实」 |
| `screenshots/14-offline-cache.png` | 离线缓存（卡片标 `09:44 缓存` + `+` 菜单灰化保留云端源） |
| `screenshots/15-coldstart-zero-leak.png` | 冷启动双路径 + AI 轻引导（零演示客户名泄漏） |
| `screenshots/16-light-xray-config-bay.png` | 浅色主题 + DSH 能力透视（第 3 层高级控制台） |

## 边界声明

- 仅用于 2026-12-21 历史设计评审，**不是**正式 DSH 插件落地代码（现行正式实现已于 `2568bd5` 落地）。
- 历史原型内将 `maxInstructionBytes` 与 `toolCatalogHash` 标为「策略演练」，两者在 `2568bd5` 现行引擎中已正式落地并启用硬锁；官方连接器扫码/OAuth 与隔离 AI 代配的零外部模拟路线见 [2026-12-30-phase-b2-mock-connector-and-oauth-architecture.md](../2026-12-30-phase-b2-mock-connector-and-oauth-architecture.md)。
