---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 A2-1：拆掉 contract-map 的 4 份合同 SHA-256 指纹锁

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) A2）

**授权：** 用户 2026-12-29 goal 直派（A2 明确含「拆 `contract-map` 4 份文档 SHA-256」）。改 `checks/rules/contract-map.ts`、`checks/gate-negative.ts`、`tests/checks/contract-map.contract.test.ts`、`docs/verification/CONTRACT-TEST-MAP.md`、`checks/README.md`、`docs/design/ARCHITECTURE.md`、`docs/verification/RULE-ENFORCER-MAP.md`（若需）；不改产品/preset/依赖。

**问题与期望结果：** `checks/rules/contract-map.ts` 在条款账之外还校验 `docs/verification/CONTRACT-TEST-MAP.md` 末尾 `contract-map-fingerprints` 的 4 份合同文档 SHA-256（并带 `--print-fingerprints` CLI）。它只在合同正文变化时强制改账（防篡改形状），不证明语义同步，反而把"改一句合同"变成重算文档指纹的仪式税。期望：**删掉 4 份 SHA 指纹块 + 指纹校验 + `--print-fingerprints`**，保留 anchor/证据/边界台账门；合同正文变更不再要求更新指纹；`gate-negative` 删掉对应的 1 个 mutation（109→108）。

**当前情况：** 新测试 `contract-map: a changed contract body is accepted without a fingerprint update for all four contracts` 改前失败（problems 含「合同指纹不匹配」）→ 改后 problems `[]`；`contract-map` 规则仍 24 条款行 0 problem。

**未决问题：** 无。

**下一步：** 复测 + 双轴 + 收口。

## 已知与未决

- 研究依据：[第四轮计划 A2](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) · Round 2 总纲 §4 / 卷三 §2。
- 不重复：A1 已提速/封假绿；本卡只拆一个官僚锁。
- 负知识：保留 anchor/证据/边界台账校验（它们是可证伪的合同）；只删「文档正文 SHA」这一层。`contract-map.ts` 自身 CLI 保留（便于本地跑规则），只删 `--print-fingerprints`。

## 方案与取舍

- **Behavioral What：** Current：改 `docs/design/*.md` 正文后 `verify` 报「合同指纹不匹配」，必须同步重算指纹；Desired：正文改动不再触发指纹校验，anchor/证据/命令可执行性仍校验。
- **Pre-Agreed Seam：** `verifyContractTestMap(root)` 返回值不变；`CONTRACTS` 仍用于覆盖检查。
- **Out of Scope：** 不动条款账行、anchor 规则、命令校验；不触碰其它 A2 锁（verification-current 散文哈希/AGENTS 行限/ROADMAP 正则/agent-notes 排版锁）。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | `CONTRACT-TEST-MAP.md` 不再有合同指纹块；正文变更 accepted；anchor/证据仍校验 |
| 状态 | `contract-map.ts` 去掉 sha256 指纹校验；`gate-negative` 去掉指纹 mutation → 108 |
| 边界 | 改合同正文（追加一行）不报；真 anchor 断链仍报（既有测试）；`--print-fingerprints` 删除 |
| 多出口 | `verifyContractTestMap` 调用方（verify/collect counts）不变；`docs/verification/CONTRACT-TEST-MAP.md`/README/ARCHITECTURE 更新 |
| 信任边界 | 仅文档哈希锁删除；不涉及运行时安全/网络/产品 |
| 漂移 | 新测试锁「改正文 accepted」；若有人重引入指纹会红 |

## 真实面

真实面：`node --test tests/checks/contract-map.contract.test.ts`（12→? 11 tests）、`node checks/rules/contract-map.ts`、`pnpm gate:negative`（mutation 108）、`pnpm verify`。

## 验收标准

1. **AC-1 · 红→绿**：`contract-map: a changed contract body is accepted without a fingerprint update for all four contracts`（4 份合同循环）改前红（报合同指纹不匹配）、改后绿；`--print-fingerprints` 不再存在。
2. **AC-2 · 锁真拆净**：`contract-map.ts` 无 `contract-map-fingerprints`/`sha256`/`printFingerprints`/`--print-fingerprints`；`CONTRACT-TEST-MAP.md` 无指纹块；active docs/README/ARCHITECTURE 不再声称有指纹锁；`gate-negative` 删掉对应 mutation（109→108）。
3. **AC-3 · 门禁不回退**：`pnpm typecheck`/`test`/`verify`/`gate:negative`/`check:full` exit 0；anchor/证据/边界台账测试全绿。

## 落地记录

开工：2026-12-29。改动：`checks/rules/contract-map.ts`、`checks/gate-negative.ts`、`tests/checks/contract-map.contract.test.ts`、`docs/verification/CONTRACT-TEST-MAP.md`、`checks/README.md`、`docs/design/ARCHITECTURE.md`。

- **先红：** 新测试（改合同正文后断言 problems=[]）在 HEAD 上 fail：`合同指纹不匹配：docs/design/DATA-CONTRACT.md 已变更`。
- **实现：** 删指纹正则块/`sha256`/`printFingerprints`/`--print-fingerprints`；删文档「## 合同指纹」节；更新 README/ARCHITECTURE；`gate-negative` 删 mutation；test 改断言正文变更 accepted + 去掉 code-fence 测试的 hash 重算。
- **绿：** `node --test tests/checks/contract-map.contract.test.ts` 11/11（accepted 测试扩到 4 份合同）；`node checks/rules/contract-map.ts` 24 clauses 0 problems；`pnpm typecheck` exit 0；`pnpm test` 1360/1360；`pnpm verify` ok；`pnpm gate:negative` 108/43.7s；`npm_config_cache=<temp> pnpm check:full` exit 0（tests 30.58s）。
- **审查驱动修复：** 首轮两轴 P1 → `checks/README.md:42` 去指纹坏输入、`:43` 变异 4→5；2026-12-19 Note 三处更新（指纹锁已拆/anchor 仍校验/删 `--print-fingerprints` 指引）；CONTRACT-TEST-MAP 去历史比较措辞；accepted 测试扩 4 份合同。二轮两轴 PASS。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `a2-1-spec-review` ∥ Standards `a2-1-standards-review`（2026-12-29，两轮）。
- **命令：** `git diff HEAD`；`node --test tests/checks/contract-map.contract.test.ts`（11/11）；`node checks/rules/contract-map.ts`；`pnpm test`（1360/1360）；`verify` / `gate:negative`（108）/ `check:full`（exit 0）。
- **结果：** 初轮 P1（README/Note 仍声称指纹门）已修；二轮 **Spec ∥ Standards PASS**（0 P0/P1）。
- **发现：** ① 只删除指纹校验，anchor/证据/边界台账门保留；② gate-negative 只少 1 个 mutation（109→108）；③ 活跃文档 grep 无指纹残留（历史 VERIFICATION/归档保留）；④ 改正文 accepted 测试覆盖 4 份合同；⑤ 首个 `pnpm test` 前 git 状态为初始，后补。
- **未覆盖：** `--print-fingerprints` 删后 flag 被静默忽略（非报错，低风险）；合同语义同步仍靠评审；真实模型未跑。

审查：通过 — Spec (a2-1-spec-review) ∥ Standards (a2-1-standards-review) / 2026-12-29 / A2-1 contract-map fingerprints.

```json issue-evidence
{
  "changes": [
    "checks/rules/contract-map.ts",
    "checks/gate-negative.ts",
    "tests/checks/contract-map.contract.test.ts",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "checks/README.md",
    "docs/design/ARCHITECTURE.md",
    "notes/implemented/process/2026-12-19-feature-escape-prevention.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md"
  ],
  "criteria": [
    { "criterion": "AC-1 红→绿：改 4 份合同正文 accepted 测试改前红（指纹不匹配）改后绿；--print-fingerprints 不再存在", "result": "pass", "evidence": "HEAD 指纹不匹配；现 4 合同循环 problems=[]；grep 无 print-fingerprints" },
    { "criterion": "AC-2 锁拆净：contract-map.ts 无指纹/sha256/printFingerprints；map 无指纹块；active docs 同步；gate-negative 109→108", "result": "pass", "evidence": "checks/rules/contract-map.ts 无上述符号；README/ARCHITECTURE/Note/CONTRACT-TEST-MAP 更新；gate-negative 108 通过" },
    { "criterion": "AC-3 typecheck/test/verify/gate-negative/check:full exit0；anchor/证据测试全绿", "result": "pass", "evidence": "typecheck 0；test 1360/1360；verify ok；gate-negative 108/43.7s；check:full exit0；contract-map tests 11/11" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "合同语义同步仍靠评审/走查（指纹锁拆后的可接受后果）",
    "--print-fingerprints flag 删除后静默忽略，非报错",
    "真实模型未跑"
  ]
}
```

## 关闭条件

## 反例走查

## 关闭条件

- AC-1..AC-3 满足；门禁 + 双轴通过；归档本卡并标 A2 进度。
