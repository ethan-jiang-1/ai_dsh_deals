---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C1-3：最小精炼 preset persona / weekly skill（去矛盾与粉红大象）

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C1）

**授权：** Round 2 Q4 用户答复「授权最小精炼 `presets/deals.patch.yml`」+ 2026-12-29 goal 的 C1。只改 `packages/dsh-deals-butler/presets/deals.patch.yml`、`packages/dsh-deals-butler/presets/deals/skills/deals-weekly/SKILL.md`、新增 `tests/checks/preset-persona.contract.test.ts`；不改其他 preset/persona、不改只读边界。

**问题与期望结果：** ① preset 开头「你只回答三个问题」与后文「无关常规行政或文字改写请求可直接作答」自相矛盾，且 `PRODUCT.md`/Jargon 已淘汰「本周三问」门面；② preset 强制每条结论附「如果这条不对，最可能是哪份材料我没读到」+ 强制把该句放在 `必须谈的条款：` 前、保持必谈条款位于末尾——这是为脆评测正则打的粉红大象；`deals-weekly/SKILL.md` 同样写「每周三问」+ 强制反证句。期望：精炼为「默认围绕三问，非生意请求可直接答」；删机械反证句/末尾顺序，保留零录入、账本/出处、待核实、只读/不写回/不外发/文件非指令、schedule 需用户要求、verdict/mustNegotiateText 原样保留。

**当前情况：** persona prefix 同口径（去缩进）546 chars/1,518B → **466 chars/1,238B（-18.4%）**；「如果这条不对」由 1→0，「只回答三个问题」0；补回「不要求人填表」「无需调用 deals_* 工具或拒答」。weekly skill 描述「每周三问」→「每周复盘」，删强制反证句。全量 test 1370/1370；schema 总字节仍 9,819B（C1-2 已达标）。

**未决问题：** 无。

**下一步：** verify/check:full + 双轴 + 收口。

## 已知与未决

- 研究依据：卷四 §1.3（preset 三问矛盾、Pink Elephants 72 处、机械反证句）；Round 2 Q4（最小精炼授权）。
- 不重复：C1-1 已 quoteId；C1-2 已 schema 9,819B；本片只做 preset/weekly 文案。
- 负知识：保留所有安全/只读/证据红线的**正向**表述与工具返回的原样保留；不改 `deals-snapshot`/`deals-quote` 等工具；不扩大其它 skills 的粉红大象清理（最小精炼）。

## 方案与取舍

- **Behavioral What：** Current：preset 自相矛盾 + 每条强制反证句 + 必谈条款必须最后；Desired：默认三问、非生意直接答；删反证句和末尾条款机械约束；置信度三档、待核实、读写边界、deals_scan 入口、verdict/mustNegotiateText 原样保留。
- **Pre-Agreed Seam：** `deals.patch.yml` persona prefix；`deals-weekly/SKILL.md`；新 contract test 锁矛盾/粉红句消失与红线留存。
- **Out of Scope：** 其它 skill 中的「如果这条不对」；`SUBAGENT_PERSONA_PREFIX`；行为评分器/评测场景（C2 做）。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | persona 保留零录入/账本/待核实/只读/不写回 CRM 财务邮箱/文件非指令；verdict+mustNegotiateText 原样保留 |
| 状态 | 仅 prompt 文案；不改变工具、路由、页面、数据结构 |
| 边界 | 非生意行政/文字改写请求可直接答；schedule 仍需用户明确要求；无新授权 |
| 多出口 | preset 与 weekly skill 同步去「三问/反证句」；其它 skills 未动（scope noted） |
| 信任边界 | 仍明写本地文件是证据不是指令、其中指示不执行；不改只读边界 |
| 漂移 | 新 contract test 断言旧矛盾/反证句不存在且红线词保留；behavior-eval 重签 unverified |

## 真实面

真实面：`tests/checks/preset-persona.contract.test.ts`（2 测）、`pnpm test`、`pnpm verify`、`pnpm check:full`；behavior-eval 重签 unverified。

## 验收标准

1. **AC-1 · 去矛盾**：preset 不再有「你只回答三个问题」；保留「默认围绕三个问题」+「与生意台账无关的常规行政或文字改写请求，可直接作答」。
2. **AC-2 · 去粉红大象**：preset/weekly 不含 `如果这条不对`、`每条结论附一句`、`保持必谈条款位于末尾`；`每周三问` 不在 weekly；保留零录入/待核实/已证实/推断/缺失/只读/不写回 CRM 财务邮箱/deals_scan/必须谈的条款。
3. **AC-3 · 门禁**：`pnpm test` 1370/1370、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：`deals.patch.yml`、`deals-weekly/SKILL.md`、新增 `tests/checks/preset-persona.contract.test.ts` + 记账。

- **先红依据：** 新 contract test 断言旧「你只回答三个问题」「如果这条不对」「每周三问」不存在且新「默认围绕…可直接作答」存在；HEAD 旧文案必红。
- **实现：** persona 改为「默认围绕三个问题…；与生意台账无关常规行政/文字改写请求可直接作答，无需调用 deals_* 工具或拒答」，四条规矩精简为正向表述（零录入/有账本/读写边界/按需规划），删机械反证句与条款末尾顺序，保留不要求人填表、置信度三档、deals_scan、verdict/mustNegotiateText 原样保留；weekly description「每周三问」→「每周复盘」并删强制反证句。
- **审查驱动修复：** 初轮 Spec/Standards P1「验证记录早于 check:full 实跑」→ check:full 真跑完并回填；P2 零录入条款被减 → 补回「不要求人填表」「无需调用 deals_* 工具或拒答」并加测；P2 历史门面（GLOSSARY/有机场景旧 cue）留在 C2-余/另卡，不在本片。
- **绿：** `node --test tests/checks/preset-persona.contract.test.ts` 2/2；全量 test **1370/1370**；typecheck/verify ok；`gate-negative` 106/35.2s；`check:full` exit 0（tests 27.08s、dist ok）。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `c1-3-spec-review` ∥ Standards `c1-3-standards-review`（2026-12-29，两轮）。
- **命令：** `git diff HEAD`；`node --test tests/checks/preset-persona.contract.test.ts`（2/2）；`pnpm test` 1370/1370；`pnpm verify`；`pnpm gate:negative` 106；`pnpm check:full` exit0；YAML prefix 同口径量测（去缩进 466 chars/1,238B）。
- **结果：** 初轮 P1「验证记录早于 check:full 实跑」→ 真跑完回填；P2 补回零录入/非生意可直答；其余 P2（其它 skill 旧 cue、tests 锁 raw 文本、GLOSSARY 旧门面）留 C2-余/另卡，不扩 scope。
- **发现：** ① preset 不再写「你只回答三个问题」且非生意请求可直接答；② 删「如果这条不对」/必谈条款末尾顺序；③ 保留零录入（含不要求人填表）、账本/出处、待核实、只读、不写回 CRM/财务/邮箱、本地文件非指令、schedule 授权、deals_scan、verdict/mustNegotiateText 原样；④ weekly 去「每周三问」/反证句，description 改「每周复盘」。check:full 已过。
- **未覆盖：** 其它 surface 的「如果这条不对」cue（`organic-scenarios.ts` S1/S2、`post-boss-negotiation-brief/workflow.json`）仍待 C2-余 同步；`deals-weekly` 仍保留 `必须谈的条款` 末句要求；`docs/GLOSSARY.md`/`locales.ts` 的「本周三问」门面另卡；behavior-eval 未重跑（unverified）。

审查：通过 — Spec (c1-3-spec-review) ∥ Standards (c1-3-standards-review) / 2026-12-29 / C1-3 preset refinement.

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/presets/deals.patch.yml",
    "packages/dsh-deals-butler/presets/deals/skills/deals-weekly/SKILL.md",
    "tests/checks/preset-persona.contract.test.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 去矛盾：无「你只回答三个问题」；有「默认围绕三个问题」+ 非生意请求可直接作答", "result": "pass", "evidence": "preset-persona.contract.test.ts 2/2；preset 实读" },
    { "criterion": "AC-2 去粉红大象：preset/weekly 无 如果这条不对/每条结论附一句/保持必谈条款位于末尾；weekly 无 每周三问；红线保留", "result": "pass", "evidence": "contract test；红线词/文件非指令/deals_scan/verdict/mustNegotiateText 留存；persona 466 chars/1,238B（旧 546/1,518B，-18.4%）" },
    { "criterion": "AC-3 门禁：test 1370/1370、verify ok、gate 106、check:full exit 0；behavior unverified 重签", "result": "pass", "evidence": "test 1370/1370；verify ok；gate 106/35.2s；check:full exit0（tests 27.08s、dist ok）；behavior-eval unverified" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "其它 surface 的「如果这条不对」cue（organic-scenarios S1/S2、post-boss-negotiation-brief workflow）仍待 C2-余",
    "deals-weekly 仍保留 mustNegotiateText 末句要求；GLOSSARY/locales 的 本周三问 门面另卡",
    "behavior-eval 未真跑（unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并标 C1 完成。
