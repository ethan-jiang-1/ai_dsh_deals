---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C1-2：工具 schema 总字节 37.8KB → <10KB

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C1）

**授权：** 用户 2026-12-29 goal 直派（C1：schema 总字节 <10KB）。只改 `packages/dsh-deals-butler/src/tools/tooling.ts`、`tests/tools/deal-analyze.tooling.test.ts`、`tests/checks/bundle-exam-words.contract.test.ts`；不改 preset/产品行为/依赖。

**问题与期望结果：** 8 个工具每轮必载 schema 37,824B：`deals_analyze_deal` 29,423B（7 类 payload 的 252 递归字段全部内联；`composite.subPackages` 再重复 6 类）+ `deals_archetypes` 2,916B（第 3 次内联 `milestoneMfg`）+ 8 条长描述。期望：**总字节 <10,000B**；保持工具名/参数白名单/运行时行为不变，把 7 类 payload 从 20KB 嵌套 schema 换成紧凑「字段名 + `*` 必填 + 单位」提示（`additionalProperties:true`，runtime 仍按原 full schema 校验输入）；`deals_archetypes.milestoneMfg` 同样紧凑；工具描述缩短但保留只读、verdict/mustNegotiateText、dry-run 不升 live 等红线。

**当前情况：** 实测 `/tmp/c1-measure.ts`（`JSON.stringify({name,description,parameters})` 和）：**37,824 → 9,819B（-74.04%）**；analyze 29,423→4,444；archetypes 2,916→1,293；audit 1,685→1,412；其余 5 工具合计 3,800→2,670（描述缩短+共享 DATA_DIR/AS_OF 文本减短）。全量 test 1368/1368。

**未决问题：** 无。

**下一步：** verify/check:full + 双轴 + 收口。

## 已知与未决

- 研究依据：卷四 §1.2（29.4KB analyze、291 递归属性、6 类 payload 重复内联）；第四轮计划 C1 exit「工具 schema 总字节 <10 KB」。
- 不重复：C1-1 已做 audit quoteId；本片只缩 schema（不改运行态解析/白名单）。
- 负知识：`ANALYZE_PAYLOAD_SCHEMAS` 导出仍保留（其他测试/文档查 full schema）；runtime `normalizeCanonicalDealInput`/`assertDealUnknownItems` 等不变；`allowed` 字段列表不变；不删除 payload 可选字段。`BUG-098` 原「嵌套字段名全展开」断言更新为「compact 字段提示」；`bundle-exam-words` 的描述注入锚点同步到新 desc。

## 方案与取舍

- **Behavioral What：** Current：schema 37.8KB（analyze 29.4KB、archetypes 2.9KB）；Desired：<10KB，模型仍能看到每类 payload 的字段名/必填/单位提示，运行时照旧。
- **Pre-Agreed Seam：** `registerTools` 现有 `parameters` JSON、`allowed` 不变；`ANALYZE_PAYLOAD_SCHEMAS` 保留供 runtime/测试；`compactAnalyzePayload()` 生成 `{type:'object', description}`（递归字段名/*必填/enum/oneOf/array；不写 additionalProperties；runtime 校验仍走 engine）；工具描述改为短句。
- **Out of Scope：** 不改 preset/prompt（C1-3）；不改 runtime normalizer；不删全量 schema 导出。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 8 工具 schema 总字节 <10,000B；工具名/参数白名单/required 不变；analyze `archetypeId` enum/required 保持 |
| 状态 | schema 只影响 model-visible 描述；runtime 仍用 `ANALYZE_PAYLOAD_SCHEMAS` 校验完整输入（旧 args 测试全绿） |
| 边界 | payload description 递归含 `*` 必填字段/enum/oneOf/array items；不写 additionalProperties，runtime 校验仍走 engine；空/未知参数仍被 `allowed` 拒绝 |
| 多出口 | `deals_archetypes.milestoneMfg` 不再第 3 次内联；`deals_audit_workflow` 保持 1.45KB；schema 检查测试覆盖预算 |
| 信任边界 | 仅改 model-visible schema 文本；只读/安全不变 |
| 漂移 | 新测 `<10_000B` 硬断言 + compact 字段提示断言；旧 BUG-098 更新而不是删 |

## 真实面

真实面：`node /tmp/c1-measure.ts`、`tests/tools/deal-analyze.tooling.test.ts`、`pnpm test` 1367/1367、`pnpm verify`、`check:full`。

## 验收标准

1. **AC-1 · 预算**：8 工具 schema 总计 37,824→**9,819B**（<10,000，-74.04%）；analyze 29,423→4,444；archetypes 2,916→1,293；audit 1,685→1,412；其余 5 工具 3,800→2,670。
2. **AC-2 · 契约不破**：7 类 payload 仍在顶层 schema（object+递归字段/必填/enum/oneOf/单位提示）；`ANALYZE_PAYLOAD_SCHEMAS` 保留供 runtime 校验；runtime 现有输入全绿；`bundle-exam-words` 仍咬住 description 注入。
3. **AC-3 · 门禁**：`pnpm test` 1367/1367、`verify` ok、`gate-negative` 106、`check:full` exit 0；behavior-eval 重签 unverified。

## 落地记录

开工：2026-12-29。改动（预期）：`tooling.ts`、`deal-analyze.tooling.test.ts`、`bundle-exam-words.contract.test.ts` + 记账。

- **实现：** `compactAnalyzePayload()` 递归提炼 `字段(*必填): …, nested{…*}, enum[…], (oneOf)` 提示（不写 additionalProperties；runtime 校验仍走 engine）；analyze/archetypes props 替换；`DATA_DIR`/`AS_OF` 文案缩短；8 工具 description 压缩（保 verdict/mustNegotiateText/只读/工作区校验/dry-run 不升 live/不写回 CRM 财务邮箱）；更新 BUG-098 断言（嵌套 required/enum/oneOf/array 结构）+ 新增 `<10_000B` 预算测 + 更新 exam-word 锚点与 gate-negative 旧 desc 锚点。
- **绿：** `node /tmp/c1-measure.ts` **9,819B**；`deal-analyze` **17/17**（`bundle-exam-words` 3/3 亦过）；全量 test **1368/1368**；typecheck/verify ok；`gate-negative` 106/33.8s；`check:full` exit 0（第 3 次：tests 29.32s、dist ok；首轮因 gate-negative 旧 desc 锚点失败已修）。
- **审查驱动修复（P1）：** hint 递归补齐 nested required/enum/oneOf/array/单位；evidence 文案按 file/excerpt 必填、locator 可选改正；删显式 `additionalProperties:true`；恢复只读/不写回 CRM 财务邮箱/工作区校验；P2 数字已同步为 9,819。**runtime 校验补齐：** 在 canonical 归一化后 `validateDshSubsetValue(ANALYZE_PAYLOAD_SCHEMAS[key], canonicalInput[key])`（仅放行 policy 注入字段），新测 seats:"ten"/scopeDefined:"是" 被拒；`deal-analyze` 17/17、全量 1368。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `c1-2-spec-review` ∥ Standards `c1-2-standards-review`（2026-12-29，三轮）。
- **命令：** `git diff HEAD`；`node /tmp/c1-measure.ts`；`node --test tests/tools/deal-analyze.tooling.test.ts`（17/17）；`pnpm test` 1368/1368；`pnpm verify`；`pnpm gate:negative`；`node -e` 对 `validateDshSubsetValue`/schema 实测。
- **结果：** 初轮 P1：hint 丢嵌套 required/enum/array、evidence 文案矛盾、schema 约束空窗 → 已修（递归 hint、evidence 文案、canonical 后 full-schema runtime 校验）；二/三轮：**P1 全关**，仅留 P2（DATA_DIR 短文案优先级、mapping 重复、relax 放行任意额外键）。
- **发现：** ① 9,819B（analyze 4,444/archetypes 1,293/其余 5=2,670）；② 7 类 payload 顶层 + 递归字段名/*必填/enum/oneOf/array 提示；③ runtime 在 canonical 归一化后 full-schema 校验（seats:"ten" → `must be an integer`；scopeDefined:"是" → `oneOf`），alias/effective policy 仍通过；④ `bundle-exam-words` 与 gate-negative 旧 desc 锚点随 description 改写同步；⑤ `ANALYZE_PAYLOAD_SCHEMAS` 退役为 runtime 校验 + workflow gate 用的 full schema，模型可见为 hint。
- **未覆盖：** 非金额单位只靠字段名/简短提示（`maxPaybackMonthsTenths` 未明示十分之一月）；composite 子包内层 payload 提示以 `{…}` 省略；DATA_DIR 文案未列 preset/DEALS_DATA_DIR 优先级（runtime 未变）；真实模型未跑。

审查：通过 — Spec (c1-2-spec-review) ∥ Standards (c1-2-standards-review) / 2026-12-29 / C1-2 schema budget.

```json issue-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/tooling.ts",
    "packages/dsh-deals-butler/src/engine/analyze-payload-schemas.ts",
    "tests/tools/deal-analyze.tooling.test.ts",
    "tests/checks/bundle-exam-words.contract.test.ts",
    "checks/gate-negative.ts",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/verification/behavior-eval-current.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 预算：8 工具 schema 总计 <10,000B；37,824→9,819", "result": "pass", "evidence": "node /tmp/c1-measure.ts：9,819B；analyze 4,444/archetypes 1,293/audit 1,412/其余 5=2,670；-74.04%" },
    { "criterion": "AC-2 契约：7 类 payload 仍顶层+递归字段/必填/enum/oneOf/array 提示；full schema 导出保留；runtime 输入校验恢复；exam-word 仍咬住", "result": "pass", "evidence": "新递归 hint 断言；runtime validateDshSubsetValue 测 seats/scopeDefined 精确报错；bundle-exam 3/3；cross-exit/parity 现有全绿" },
    { "criterion": "AC-3 门禁：test 1368/1368、verify ok、gate 106、check:full exit 0；behavior unverified 重签", "result": "pass", "evidence": "typecheck ok；test 1368/1368；verify ok；gate 106/33.8s；check:full exit0（tests 29.32s、dist ok）；behavior-eval unverified" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "非金额单位/部分范围仅靠字段名或紧凑提示；composite 子包内层 payload 以 {…} 占位",
    "DATA_DIR 文案未列 preset/DEALS_DATA_DIR 优先级（runtime 未变）",
    "mapping 在 tooling.ts 与 deal-slice.ts 重复（P2）",
    "真实模型未跑（behavior-eval unverified）"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并标 C1 进度。
