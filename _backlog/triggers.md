# triggers.md · 活触发条件索引

> 这是可选的短索引，不是计划池、授权来源或额外检查门。只登记工作中自然可见、容易遗漏且一旦出现会改变既有决定的具体观察；完整理由留在 owner 卡片、Agent Note 或文档。空表是合法状态。

| 对象 | 当前决定 | 具体观察（出现位置） | owner |
|---|---|---|---|
| 首页数据源 | 面板先读 Host `deals-butler` 行的单一 `dataDir` 或 `DEALS_DATA_DIR`（默认演示目录）；生意管家会话工具读 preset 行或会话工作区 | 老板在真实工作区打开侧栏，面板显示的内容与当前工作区/会话不一致 → 启动工作区绑定；若老板接受单一公司目录并配置 `dataDir`，收口为部署说明 | [首页工作区绑定](issues/2026-12-17-02-home-workspace-binding.md) |
| L0 数据入口 | V0.1 脚手架先直读 CSV 导出；Excel `.xlsx` 尚未直读 | 老板的真实 Excel 无法或不愿导出 CSV，或同一工作簿的合并单元格/日期格式进入证据链 → 启动 xlsx 适配与样例验证 | [L0 Excel 直读](issues/2026-12-17-04-l0-xlsx-direct-read.md) |
| L1 数据入口 | V0.1 只用本地文件与工作区；不接邮箱/飞书 | 拿到邮箱或飞书权限且零录入价值可量化，或老板要求把会议纪要/邮件纳入周判断 → 先做只读探针，再走 L1 采证卡 | [L1 采证边界](issues/2026-12-17-05-l1-evidence-intake.md) |
| 周节奏 | 节奏与提醒用 DSH scheduling 能力；当前只在 skill 中写明流程，未替老板创建任务 | 老板明确要求「每周三次主动开口」或进入稳定试点 → 在生意管家会话里创建三条 schedule，并用首两轮验证目标 preset / 会话选择正确 | [周节奏落地](issues/2026-12-17-06-weekly-rhythm.md) |
| 财务与风险口径 | V0.1 使用 `规则.json` + 代码默认值；老板尚未确认 | 老板/财务给出毛利率底线、阶段概率、停滞天数、质保/垫资口径，或否定默认值 → 更新规则文件并使每条判断的假设可追溯 | [规则阈值校准](issues/2026-12-17-00a-rule-threshold-calibration.md) |
| 证据打开原文 | 首页面板显示证据出处与摘录，尚不能从面板打开真实原文文件 | 老板要求「点开看原文」或证据点击率成为验收指标 → 结合工作区文件服务/会话路径接原文打开，保留来源坐标 | [证据打开原文](issues/2026-12-17-03-evidence-open-original.md) |
| 采纳与证据指标 | V0.1 不落采纳率/证据点击率账本 | 老板要求按验收指标回看三个月，或开始有真实判断需要验证 → 设计推荐记录与采纳/点击的归集方式 | [验收指标载体](issues/2026-12-17-07-acceptance-metrics.md) |
| DSH 版本 | 本包声明 `engines.dsh` 并以当前运行 `0.3.0-rc.2` 验证 | DSH 升级到 0.3.0 正式、0.3.x 或 0.4 后出现 `incompatible-version`、preset 加载失败或 client slot 变化 → 先读运行版本文档与变更说明，再跑 L1/L2 挂载核实，不先用版本豁免绕过 | [运营手册](../docs/operations/OPERATIONS.md) · [Agent Note](../notes/implemented/architecture/2026-12-17-home-panel-reads-a-host-route.md) |
| 页面视觉与真实 preset 会话 | 独立 harness 可启动，preset 子插件挂载已用探针验证；没有浏览器控制，未做页面视觉与真模型回合验证 | 有人能启动独立 harness 并用带认证的浏览器新建「生意管家」会话时 → 按验证记录逐项核对首页浅/深色、窄屏、证据折叠、刷新/失败态、真实三问回答；发现缺陷引用旧交付卡建新卡或修复 | [验证记录](../docs/verification/VERIFICATION.md) |
