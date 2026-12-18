---
status: 已结
opened: 2026-12-17
---

# 引擎、证据与回放的加固

> 立卡：2026-12-17 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [回放与来源记录范围](../../../notes/implemented/architecture/2026-12-17-replay-and-source-record-scope.md) · [EVIDENCE](../../../docs/design/EVIDENCE.md) · [ARCHITECTURE](../../../docs/design/ARCHITECTURE.md)

**问题与期望结果：** [已归档的框架评审汇总](2026-12-17-post-framework-review-iteration.md) 记录了一批已经改过、但缺专门回归测试的引擎/证据问题；[DSH 技术支持调研](../research/requirements-v01-review/2026-12-17-dsh-technical-support.md) 又发现当前文档对「全量可回放」的承诺超过了 DSH 0.3.0-rc.2 的事实（面板计算不在会话日志、思维链取决于 provider、Trajectory 原始工具值只在内存、没有防篡改）。期望把引擎缺口补成可复跑的测试，并把证据/回放的产品表述收窄到真实能力，避免在真实数据或 L1 接入后才发现「以为能回放」。
**当前情况：** 已有部分代码修复（底线/目标价取满足门槛的最低整数分、无法解析的相关信号降级、符号链接 containment、规则域校验、报价溢出隔离、证据原文哈希/字节并入来源、中间表/快照不能当原文证据）。但坏信号行降级、决策链字段优先级、证据来源哈希/自引用拒绝、符号链接、规则域校验、报价异常与有界数值仍缺针对性负向样例；`overview`/`quote` 还没有像 `health` 一样携带规则警告；重复商机/报价 ID 没有去重/提示。文档方面，[EVIDENCE.md](../../../docs/design/EVIDENCE.md) 把 DSH 会话日志说成记录「模型思维链」；技术调研确认只记录 provider 实际交付的 reasoning 前缀，且首页 Host 路由的三问计算不在会话日志里。
**未决问题（owner 2026-12-17 已决定）：** 回放范围收窄为「会话内模型可见上下文可重建 + 来源清单 + 周快照」，不声称完整思维链/防篡改；V0.1 不为首页新增产品级 append-only 来源记录；保留 `needed`，不新增 who-to-fill 结构化字段。决定与替代方案见 [回放与来源记录范围](../../../notes/implemented/architecture/2026-12-17-replay-and-source-record-scope.md)。
**下一步：** 文档事实已按 owner 决定修正（`docs/design/EVIDENCE.md`、`docs/design/ARCHITECTURE.md` 不再声称完整思维链/全量可回放）；按验收标准补回归测试、overview/quote 规则警告与重复 ID 行为，并跑 `pnpm check`。面板级来源记录、who-to-fill 若未来要做，另开卡并写 Note，不在本卡偷偷加。

## 已知与未决

- **历史 Agent Note 与否决边界核对：** 数字由代码计算见 [Agent Note](../../../notes/implemented/architecture/2026-12-17-numbers-run-in-code.md)；只读与本地写入口见 [V0.1 只读](../../../notes/implemented/architecture/2026-12-17-read-only-until-v1.md)。本卡修事实与回归测试，不改变只读或确定性引擎的决定。
- **与 01 的边界：** 首页公示文案和 UI 信任项归 01；数据/引擎行为、证据结构和「可回放」文档表述归本卡。首页信任项若涉及数据字段，先在本卡或对应数据卡定义，再在 01 展示。
- **与 05 的边界：** 外部内容 prompt injection、schedule 工具面、连接器权限归 05 的 L1 安全评审；本卡只修已有本地证据/引擎的加固。

## 方案与取舍

- **测试先行：** 每项先有最小红样例/负向样例，再修逻辑；不能只靠现有绿测试和人工评审。
- **事实对齐：** 把「全量可回放」限定为可验证的 DSH 事实。会话日志是审计底稿，不是防篡改存证，也不包含 provider 没返回的思维链；首页面板计算不进入会话日志。V0.1 不新增产品级 append-only 来源记录，审计依据是来源清单 + 周快照；文档用现在时描述真实能力。
- **不为了写文档改决定：** 已记录的确定性引擎、只读、Host 路由决定保持；本卡只纠正对平台能力和现有实现的事实描述。
- **owner 决定（2026-12-17）：** 回放范围、首页来源记录、who-to-fill 三项已由用户授权 owner 决定并记录在 [回放与来源记录范围](../../../notes/implemented/architecture/2026-12-17-replay-and-source-record-scope.md)；本卡不再等这三项。

## 验收标准

- 评审汇总中列出的每个引擎/证据缺口有一个可复跑的负向回归样例，且 `pnpm test`、`pnpm verify` 绿。
- `overview`/`quote` 的规则警告、重复 ID/异常隔离行为与 `health` 一致或有明确差异说明。
- 证据与回放相关文档不再声称 DSH 记录 provider 未返回的思维链/全部原始工具值；明确首页计算不在会话日志；任何产品级来源记录的承诺有对应决定/卡。
- 没有改变数字口径、只读边界或公共工具 schema；若为了修 bug 必须改公共行为，先回到用户。
- 如界面文案或状态随之变化，按 08 追加到 [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md)。

## 落地记录

**开工：** 2026-12-17（05 已交付）。范围：补齐评审缺口的负向回归、overview/quote 规则警告、重复商机/报价 ID 去重提示、UI 数据与口径合并规则警告、回放文档事实复核；不改数字口径、只读边界或工具 schema。

**红：**
- `tests/engine/hardening.test.ts`：overview/quote 规则警告断言在实现前失败（`rulesSource` 为 `undefined`，读取 `status` 报错）；重复商机 ID 测试失败（高置信在途 `300000000 !== 100000000`）；重复报价 ID 测试失败（`2 !== 1`）。
- `tests/client/view-render.test.ts`：DataDrawer 规则合并测试在实现前失败（只显示 health 的规则警告，overview/quotes 警告不可见）。
- 其余既有修复的负向守卫（坏信号行降级、决策链字段优先级、证据自引用/中间表、符号链接 containment、来源哈希/字节、规则域校验、报价边界/无解隔离、底线/目标价最低整数分）在补测试时已为绿；它们是本卡的回归守卫，不再重复声称红。

**变更：** `records.ts` 增加 `dedupeById`（保留第一行、报告重复）；`health.ts`/`overview.ts`/`quote.ts` 使用重复 ID 去重并把重复写入 `unknowns`；`overview`/`quote` 输出补 `rulesSource`/`rulesWarnings`；`src/tools/render.ts` 为三问输出增加规则行；client DataDrawer 合并 overview/health/quotes 的规则警告；新增 `tests/engine/hardening.test.ts`，扩充 `tests/engine/rules.test.ts` 与 client 测试；DATA-CONTRACT 增加重复 ID/规则警告/异常隔离合同；EVIDENCE 补重复/异常行提示；UI 记录与截图 [08-rules-warnings.png](../research/ux-ui-v1-prototype/screenshots/08-rules-warnings.png)；`probes/page-smoke.ts` 增加可选 `PAGE_SMOKE_SCROLL_DRAWER` 以便截取数据与口径底部。文档事实复核：`docs/design/EVIDENCE.md`/`ARCHITECTURE.md` 不再出现「完整思维链/全量可回放」的承诺，首页计算不在会话日志。

**逐条验收：**
| 验收标准 | 结果 | 证据 |
|---|---|---|
| 评审缺口各有可复跑负向回归 | pass | `tests/engine/hardening.test.ts`（坏信号降级、决策链优先级、自引用/中间表、符号链接、来源哈希/字节、报价边界/无解、底线/目标价、规则警告、重复 ID）；`tests/engine/rules.test.ts`（规则域）；`tests/client/view-render.test.ts`（UI 规则合并） |
| overview/quote 规则警告、重复 ID/异常隔离与 health 一致或有说明 | pass | 三问都输出 `rulesSource`/`rulesWarnings` 且渲染；重复商机/报价只取第一行并进入 `unknowns`；`deals_scan` 仍报告原始行数（合同已写）；坏信号/坏报价降级/隔离 |
| 证据/回放文档不过度承诺 | pass | 复核 `docs/design/EVIDENCE.md`/`ARCHITECTURE.md`；会话日志只记录 provider 实际交付的 reasoning 前缀；首页计算不在会话日志；无新增产品级 append-only 来源记录 |
| 不改数字口径/只读边界/工具 schema | pass | 未改算法、只读边界、工具参数 schema；新增输出字段与重复 ID 行为按本卡验收；无新写入面 |
| UI 记录 | pass | [UI/UX 设计演进](../research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md) 08 实现记录；[08-rules-warnings.png](../research/ux-ui-v1-prototype/screenshots/08-rules-warnings.png)；无版面重做 |

**验证命令：** `node --test tests/engine/hardening.test.ts`、`node --test tests/engine/rules.test.ts`、`node --test tests/client/view-render.test.ts`、`pnpm test`（98/98）、`pnpm check`、`pnpm probe:harness`、`pnpm probe:page`（CSV demo 与临时无效规则文件）均 exit 0。

审查：通过 — 自审（2026-12-17；范围：重复 ID 去重、规则警告输出与显示、异常隔离、回放文档事实、回归测试；未改数字口径/只读边界/工具 schema）。

**未验证边界：** 真实 DSH 会话中的模型可见上下文回放（provider 未返回的 CoT、首页计算、Trajectory live-only 值不在日志）；没有新增产品级 append-only 来源记录或 who-to-fill 字段；DSH 版本升级后的回放事实可能变化；浅色/窄屏/键盘焦点与真人可用性。本卡不声称已验证真实模型会话的回放。

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/records.ts",
    "packages/dsh-deals-butler/src/engine/health.ts",
    "packages/dsh-deals-butler/src/engine/overview.ts",
    "packages/dsh-deals-butler/src/engine/quote.ts",
    "packages/dsh-deals-butler/src/tools/render.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/engine/hardening.test.ts",
    "tests/engine/rules.test.ts",
    "tests/client/view-render.test.ts",
    "docs/design/DATA-CONTRACT.md",
    "docs/design/EVIDENCE.md",
    "probes/page-smoke.ts",
    "_backlog/_archived/research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md",
    "_backlog/_archived/research/ux-ui-v1-prototype/README.md",
    "_backlog/_archived/research/ux-ui-v1-prototype/screenshots/08-rules-warnings.png"
  ],
  "criteria": [
    { "criterion": "评审缺口各有可复跑负向回归", "result": "pass", "evidence": "tests/engine/hardening.test.ts、tests/engine/rules.test.ts、tests/client/view-render.test.ts" },
    { "criterion": "overview/quote 规则警告、重复 ID/异常隔离与 health 一致或有说明", "result": "pass", "evidence": "三问输出 rulesSource/rulesWarnings 且渲染；重复商机/报价只取第一行并进入 unknowns；scan 原始行数差异写入 DATA-CONTRACT；坏信号/坏报价隔离" },
    { "criterion": "证据/回放文档不过度承诺", "result": "pass", "evidence": "复核 EVIDENCE/ARCHITECTURE；provider 未返回的 CoT/首页计算/Trajectory live-only 值不在日志；无新增 append-only 来源记录" },
    { "criterion": "不改数字口径/只读边界/工具 schema", "result": "pass", "evidence": "未改算法、只读边界、工具参数 schema；新增输出字段与重复 ID 行为按本卡验收；无新写入面" },
    { "criterion": "UI 记录", "result": "pass", "evidence": "UI/UX 设计演进 08 实现记录；08-rules-warnings.png；无版面重做" }
  ],
  "gates": [
    { "command": "node --test tests/engine/hardening.test.ts", "exit": 0 },
    { "command": "node --test tests/engine/rules.test.ts", "exit": 0 },
    { "command": "node --test tests/client/view-render.test.ts", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "PAGE_SMOKE_DATA_DIR=<rules fixture> PAGE_SMOKE_SCROLL_DRAWER=1 pnpm probe:page", "exit": 0 }
  ],
  "unverified": [
    "真实 DSH 会话中的模型可见上下文回放",
    "provider 未返回的思维链与首页计算/ Trajectory live-only 值的日志覆盖",
    "产品级 append-only 来源记录与 who-to-fill 字段（未做，按决定后置）",
    "DSH 版本升级后的回放事实",
    "浅色主题、窄屏、真实键盘焦点与真人可用性"
  ]
}
```

## 关闭条件

上述回归测试和文档事实修正完成；回放范围、首页来源记录、who-to-fill 的 owner 决定已记录在 Note；若未来要加来源记录或 who-to-fill，另开卡，不以本卡代替其验收。
