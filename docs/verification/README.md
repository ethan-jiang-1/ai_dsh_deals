# 验证记录

这里放一次交付实际跑过的证据与没验证到的边界。它不是实时指标，也不是愿望清单；复跑命令与计数以命令输出为准。决定理由在 [notes/](../../notes/README.md)，当前未决问题在 [_backlog/](../../_backlog/README.md)。

| 文档 | 用途 |
|---|---|
| [VERIFICATION.md](VERIFICATION.md) | 最近一次交付验证实际跑过的表面与未验证边界；含首页浏览器检查单 |
| [current-dsh.json](current-dsh.json) | 当前验证 DSH 版本与 Node 要求的唯一机器可读源 |
| [CONTRACT-TEST-MAP.md](CONTRACT-TEST-MAP.md) | 核心合同 → 测试/探针的追踪账；`verify` 会检查链接与覆盖 |
| [RULE-ENFORCER-MAP.md](RULE-ENFORCER-MAP.md) | 本仓规则 ↔ 强制执行手段（L1–L5 / 棘轮 / 高危缺口）对照表 |
| [FEATURE-MAP.md](FEATURE-MAP.md) | 7 条端到端旅程、对应测试/探针与历史高频坑位（Gotchas）速查表 |
| [E2E-ASSET-MAP.md](E2E-ASSET-MAP.md) | `check:runtime` 探针资产台账：观察面 / 为什么不能下沉 / 行数 / 耗时，以及新探针准入 |
| [BEHAVIOR-EVAL-PROTOCOL.md](BEHAVIOR-EVAL-PROTOCOL.md) | opt-in 模型行为评测协议（`behavior-eval`：Tier 1 确定性 Transcript 探针 + Tier 2 异厂商盲评模板；原称 L4） |
| [ARCHETYPE-WALKTHROUGH-CHECKLIST.md](ARCHETYPE-WALKTHROUGH-CHECKLIST.md) | 6+1 类生意显性化 5 分钟真人老板 / 顾问走查清单（当前 `human-pending`） |
| [E2E-HUNT-2026-12-27.md](E2E-HUNT-2026-12-27.md) | 2026-12-27 V9 E2E 猎人轮：57 张活跃缺陷与 E2E 工具投资判断（只报不修） |
| [E2E-HUNT-2026-12-27-ROUND2.md](E2E-HUNT-2026-12-27-ROUND2.md) | 2026-12-27 第二轮 E2E 猎人轮：RE-61 五通道 × 双轨 Oracle，初轮 27 张 P1（BUG-514–540），收口共关闭 29 张（BUG-514–542） |

验证按表面说：引擎测试、`pnpm verify`、真安装、真会话、真页面是不同证据面；没有浏览器/页面观察就写「视觉未验证」，不把组件测试当成页面已验证。自动门禁见 [checks/README.md](../../checks/README.md) 与 [checks/AGENTS.md](../../checks/AGENTS.md)。
