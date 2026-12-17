---
status: 待落地
opened: 2026-12-17
---

# 引擎、证据与回放的加固

> 立卡：2026-12-17 ｜ 状态：待落地 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：否

去向：implemented — [回放与来源记录范围](../../notes/implemented/architecture/2026-12-17-replay-and-source-record-scope.md) · [EVIDENCE](../../docs/design/EVIDENCE.md) · [ARCHITECTURE](../../docs/design/ARCHITECTURE.md)

**问题与期望结果：** [已归档的框架评审汇总](../_archived/settled_issues/2026-12-17-post-framework-review-iteration.md) 记录了一批已经改过、但缺专门回归测试的引擎/证据问题；[DSH 技术支持调研](../research/requirements-v01-review/2026-12-17-dsh-technical-support.md) 又发现当前文档对「全量可回放」的承诺超过了 DSH 0.3.0-rc.2 的事实（面板计算不在会话日志、思维链取决于 provider、Trajectory 原始工具值只在内存、没有防篡改）。期望把引擎缺口补成可复跑的测试，并把证据/回放的产品表述收窄到真实能力，避免在真实数据或 L1 接入后才发现「以为能回放」。
**当前情况：** 已有部分代码修复（底线/目标价取满足门槛的最低整数分、无法解析的相关信号降级、符号链接 containment、规则域校验、报价溢出隔离、证据原文哈希/字节并入来源、中间表/快照不能当原文证据）。但坏信号行降级、决策链字段优先级、证据来源哈希/自引用拒绝、符号链接、规则域校验、报价异常与有界数值仍缺针对性负向样例；`overview`/`quote` 还没有像 `health` 一样携带规则警告；重复商机/报价 ID 没有去重/提示。文档方面，[EVIDENCE.md](../../docs/design/EVIDENCE.md) 把 DSH 会话日志说成记录「模型思维链」；技术调研确认只记录 provider 实际交付的 reasoning 前缀，且首页 Host 路由的三问计算不在会话日志里。
**未决问题（owner 2026-12-17 已决定）：** 回放范围收窄为「会话内模型可见上下文可重建 + 来源清单 + 周快照」，不声称完整思维链/防篡改；V0.1 不为首页新增产品级 append-only 来源记录；保留 `needed`，不新增 who-to-fill 结构化字段。决定与替代方案见 [回放与来源记录范围](../../notes/implemented/architecture/2026-12-17-replay-and-source-record-scope.md)。
**下一步：** 文档事实已按 owner 决定修正（`docs/design/EVIDENCE.md`、`docs/design/ARCHITECTURE.md` 不再声称完整思维链/全量可回放）；按验收标准补回归测试、overview/quote 规则警告与重复 ID 行为，并跑 `pnpm check`。面板级来源记录、who-to-fill 若未来要做，另开卡并写 Note，不在本卡偷偷加。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 数字由代码计算见 [Agent Note](../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)；只读与本地写入口见 [V0.1 只读](../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)。本卡修事实与回归测试，不改变只读或确定性引擎的决定。
- **与 01 的边界：** 首页公示文案和 UI 信任项归 01；数据/引擎行为、证据结构和「可回放」文档表述归本卡。首页信任项若涉及数据字段，先在本卡或对应数据卡定义，再在 01 展示。
- **与 05 的边界：** 外部内容 prompt injection、schedule 工具面、连接器权限归 05 的 L1 安全评审；本卡只修已有本地证据/引擎的加固。

## 方案与取舍

- **测试先行：** 每项先有最小红样例/负向样例，再修逻辑；不能只靠现有绿测试和人工评审。
- **事实对齐：** 把「全量可回放」限定为可验证的 DSH 事实。会话日志是审计底稿，不是防篡改存证，也不包含 provider 没返回的思维链；首页面板计算不进入会话日志。V0.1 不新增产品级 append-only 来源记录，审计依据是来源清单 + 周快照；文档用现在时描述真实能力。
- **不为了写文档改决定：** 已记录的确定性引擎、只读、Host 路由决定保持；本卡只纠正对平台能力和现有实现的事实描述。
- **owner 决定（2026-12-17）：** 回放范围、首页来源记录、who-to-fill 三项已由用户授权 owner 决定并记录在 [回放与来源记录范围](../../notes/implemented/architecture/2026-12-17-replay-and-source-record-scope.md)；本卡不再等这三项。

## 验收标准

- 评审汇总中列出的每个引擎/证据缺口有一个可复跑的负向回归样例，且 `pnpm test`、`pnpm verify` 绿。
- `overview`/`quote` 的规则警告、重复 ID/异常隔离行为与 `health` 一致或有明确差异说明。
- 证据与回放相关文档不再声称 DSH 记录 provider 未返回的思维链/全部原始工具值；明确首页计算不在会话日志；任何产品级来源记录的承诺有对应决定/卡。
- 没有改变数字口径、只读边界或公共工具 schema；若为了修 bug 必须改公共行为，先回到用户。
- 如界面文案或状态随之变化，按 08 追加到 [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)。

## 落地记录

2026-12-17：owner 决定已记录（回放范围、首页来源记录、who-to-fill）；文档事实已修正：`docs/design/EVIDENCE.md` 不再声称记录完整思维链，`docs/design/ARCHITECTURE.md` 把「全量可回放」收窄为「会话内可重建」。回归测试、overview/quote 规则警告与重复 ID 等仍待实现；本卡保持 `待落地`。

## 关闭条件

上述回归测试和文档事实修正完成；回放范围、首页来源记录、who-to-fill 的 owner 决定已记录在 Note；若未来要加来源记录或 who-to-fill，另开卡，不以本卡代替其验收。
