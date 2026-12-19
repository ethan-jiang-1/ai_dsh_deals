# 第二版老板体验 · 离线试算原型

> 从 [研究题名页](../README.md) 进入。这里是可交互的研究原型：**所有数据均为虚构**，不连 DSH、报价系统、CRM、财务、邮件或合同，不保存到磁盘，也不代表正式产品已实现。没有真人测试，不能用于真实报价或审批。

## 打开

直接用浏览器打开 [review.html](review.html)；无需启动服务器。它是单文件离线页面，CSP `default-src 'none'`，运行时没有外部请求。每次打开或刷新都会回到当前虚构原稿。

四页：

1. **今天这一单**：原价试算 33.08%，指出新增范围未确认，以及下一步只补清单、不先承诺。
2. **接着问**：基于已保存条件回答三条预置问题或自写问题。它只是本地关键词规则脚本，不是真 LLM。
3. **拆开算**：改实施人天、质保、首付、垫资；草稿重算、明确保存、上次保存快照；接收模拟运输费后先待核，再由人决定是否纳入并保存；回读原稿、下载已保存 JSON。
4. **数据与连接**：分别切换原报价、CRM 备注、来信、财务应收的模拟读取范围；合同处于「未接入（未读取）」。这些开关不改变任何企业权限。

## 可核对的状态

- 试算使用 BigInt 整数分和基点；金额以 `¥` 展示到分，毛利率两位小数。原稿：收入 ¥6,238,532.11、成本 ¥4,174,877.21、毛利 ¥2,063,654.90、毛利率 33.08%。
- 草稿不等于保存值；未保存时下载按钮不可用，回答与快照只基于已保存条件；改条件会清掉旧回答。
- 运输费 `¥25,000.00` 收件时不改已保存原稿；未决定前不能保存当前条件。核准后只加一次；恢复原稿仍保留已经核准并保存的运输费；重新读取来源不产生第二次费用。
- 撤回原报价会停止当前试算与保存；重新读取后历史保存值仍在。撤回 CRM 会阻止保存和提问。撤回来信后，回答明确写「来信未采用，不引用客户请求」。合同从未被读入。
- 页面内对「虚构」「非正式」「未发送」「不是合同/审批」有标识；回答是本地规则解释，不代发、不签约、不写外部系统。

## 源文件与重建

- [scenario.ts](scenario.ts)：唯一虚构样本参数。
- [core.ts](core.ts)：`calc`、`createModel` 与状态转换。
- [view.ts](view.ts)：页面、表单、键盘可达按钮与操作事件（直接挂载到 `#root`）。
- [interface.ts](interface.ts)：基础 CSS 与转译接口类型。
- [package.ts](package.ts)：将上述源码打成一个 HTML，写到 `review.html`。

在工作区根目录重建并检查：

```sh
node _backlog/research/boss-first-minute/prototype/package.ts
node --test --test-timeout=3500 _backlog/research/boss-first-minute/prototype/check/semantics.ts
node _backlog/research/boss-first-minute/prototype/check/typecheck.ts
node _backlog/research/boss-first-minute/prototype/check/core-diff.ts
node _backlog/research/boss-first-minute/prototype/check/trial.ts
```

最后一次本地运行（2026-12-19）：构建生成当前离线 HTML；模型语义 12 项全部通过；类型检查 0 错误；六组假设计算字段与原 `computeQuoteCosts` 一致且阈值相邻点成立；[trial.ts](check/trial.ts) 在临时 headless Chrome 中经真实鼠标/键盘通过 7 段流程、0 个脚本异常、0 个非 file 网络请求。`trial.ts` 依赖 macOS 的 Google Chrome，不是产品运行时依赖。

截图来自最后重跑的候选/原型（[桌面首屏](screenshots/v2-brief-desktop.png)、[修改假设](screenshots/v2-figures-draft.png)、[待核运输费](screenshots/v2-fee-pending.png)、[数据与连接](screenshots/v2-sources-desktop.png)、[接着问](screenshots/v2-chat-desktop.png)、[390px 窄屏](screenshots/v2-brief-mobile.png)）。只目视核过这些截图与实测无横向溢出，未做完整无障碍审计、其他浏览器或真人测试。

## 已知边界

- 这是一个离线 UX 原型，不是 DSH 客户端插件、不是企业报价引擎的替代品；没有账号、权限、真实接入、真实 MCP/OAuth、合同状态变更、财务记账或邮件发送。
- 只对虚构的固定样本和六个数值组合与既有成本纯函数做过对照；未证明所有输入、商业正确性或实际业务决策。模型定价是阈值搜索，不是成交承诺。
- 浏览器验证限于当前 macOS Chrome（1440×1024 与 390×844 两档）；键盘顺序、屏幕阅读器、色弱/对比、其他语言、打印和跨浏览器未完整验收。
- `review.html` 是生成物；请改 TypeScript 源后重建，不手改生成 HTML。前一版的失败试验文件已清理，过程见 [红蓝复核与验收边界](../2026-12-19-boss-first-minute-review.md)。
