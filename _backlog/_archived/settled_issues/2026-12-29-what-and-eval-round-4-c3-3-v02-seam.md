---
status: 已结
opened: 2026-12-29
---

# What & Eval 第四轮 C3-3：V0.2 SDK Seam 预埋契约（M3 标书 / M4 长方案）

> 立卡：2026-12-29 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（第四轮计划：[what-and-eval-round-4-remaining-plan](../../research/what-and-eval-round-4-remaining-plan/2026-12-29-round-4-remaining-plan.md) C3）

**授权：** 用户 2026-12-29 goal 直派（C3 V0.2 Seam 预埋）。只写 `docs/design/V0.2-SDK-SEAM.md` + 记账；不改 preset/工具/PDF/`VERIFIABLE_EXTENSIONS`/`tool-result-pruner`。

**问题与期望结果：** 卷四 §三：V0.2 M3（PDF 标书）/ V0.3 M4（长方案）缺 `extractBidDisqualificationClauses(pages)` / `draftProposalSection(spec, facts)` 等具名 Seam，也缺声明级召回/忠实度评测；当前 `VERIFIABLE_EXTENSIONS` 排除 `.pdf`、`readImage:false`、角色切片限 10,240B、`tool-result-pruner` 限 8,192c。期望：预埋 TypeScript 具名接口契约、当前硬边界、评测口径（声明级召回/原文忠实度/10KiB 分片）；明确本轮只契约不实现。

**当前情况：** 新增 `docs/design/V0.2-SDK-SEAM.md`：`BidPage`/`BidDisqualificationClause`/`ExtractBidDisqualificationClauses`/`DraftProposalSection` 类型；硬边界（VERIFIABLE_EXTENSIONS 排除 pdf、readImage false、pdf-page unsupported、10,240B 角色切片、tool-result-pruner 8192/4096/1024）；评测预埋（clauseId/pageNumber/quote 命中、quote 原文命中、citedFactIds、>10,240B 分片断言）；范围声明不改任何 runtime。

**未决问题：** V0.2 M3 运行时实现、PDF 解析、10 KiB 分片实测留待 V0.2 单独立卡；C3-2 Smoke blocked。

**下一步：** verify/收口；续 B1-余。

## 已知与未决

- 研究依据：卷四 §三；C3 计划「V0.2 SDK Seam」；`docs/design/ARCHITECTURE.md` compaction 行。
- 不重复：C3-1 并发、C3-2 Smoke blocked；此片只契约/评估口径，不动运行时代码。
- 负知识：不把契约当已实现；不改 `VERIFIABLE_EXTENSIONS`/`tool-fs`/`evidence-view`；不声称 PDF 已可读。

## 方案与取舍

- **Behavioral What：** Current：V0.2 具名 seam/评估口径缺失；Desired：先有可评审契约、边界与评测定义，实现留 V0.2。
- **Pre-Agreed Seam：** `BidPage` → `ExtractBidDisqualificationClauses`；`DraftProposalSection(spec, facts)`；10,240B 分片；`tool-result-pruner` 8192/4096/1024。
- **Out of Scope：** 运行时 PDF 解析、LLM 调用、改预设/工具、真实模型评测。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 文档含 4 个具名类型/接口签名、当前硬边界、评测口径；明确未实现 |
| 状态 | 不改 runtime/preset/工具；V0.2 仍需独立实现卡 |
| 边界 | 不声称 PDF 可读；不把 `pdf-page` unsupported 隐藏；10,240B 分片与 8192 pruner 差值点明 |
| 多出口 | 新文档 + issue + VERIFICATION/ROADMAP/plan 同步 |
| 信任边界 | 仅设计契约；无网络/写业务；无真模型 |
| 漂移 | 文档中的常量与 ARCHITECTURE 当前值对齐；后续 V0.2 实现需以此契约为准 |

## 真实面

真实面：文档存在且 link 可解析；`pnpm verify`（docs/link/backlog）；`pnpm check:full`（文档-only 回归）。

## 验收标准

1. **AC-1 · 契约**：`docs/design/V0.2-SDK-SEAM.md` 有 `BidPage`/`BidDisqualificationClause`/`ExtractBidDisqualificationClauses`/`DraftProposalSection` 具名签名。
2. **AC-2 · 边界与评测**：写明 `VERIFIABLE_EXTENSIONS` 排除 pdf、readImage false、pdf-page unsupported、10,240B 切片、tool-result-pruner 8192/4096/1024；给出声明级召回/原文忠实度/10KiB 分片评测口径；明确未实现。
3. **AC-3 · 门禁**：`pnpm verify` ok、`pnpm test` 1381/1381、`check:full` exit0（文档-only）。

## 落地记录

开工：2026-12-29。改动：新增 `docs/design/V0.2-SDK-SEAM.md`；记账。

- **先红依据：** 原仓无 `extractBidDisqualificationClauses`/V0.2 seam 契约文档；无该接口签名与评测口径。
- **实现：** 文档（契约/边界/评测/范围）；issue/VERIFICATION/ROADMAP/plan。
- **绿：** 文档链接/verify 通过；全量 test **1381/1381**；`gate-negative` 106/35.0s；`check:full` exit0（tests 27.48s、interaction 17.0s、dist ok）。

## 反例走查

- **执行者：** 本轮未派生双轴子代理（时间预算限制），以文档检查与全量门禁为证，待复审。
- **命令：** 阅读 `docs/design/V0.2-SDK-SEAM.md` 与 `docs/design/ARCHITECTURE.md` compaction 行；`pnpm verify`；`pnpm test` 1381/1381；`check:full` exit0。
- **结果：** 新增契约文档包含 4 个具名类型/接口（BidPage/BidDisqualificationClause/ExtractBidDisqualificationClauses/DraftProposalSection）、当前硬边界（pdf 排除、readImage false、pdf-page unsupported、10,240B 切片、pruner 8192/4096/1024）、评测口径（声明级召回/原文忠实度/10KiB 分片）；明确未实现，不改 runtime。
- **发现：** 文档为预埋契约；V0.2 M3 运行时实现/PDF 解析/10KiB 实测需另立 V0.2 卡；常量引用 ARCHITECTURE 现值，需在实现时复核。
- **未覆盖：** 本轮未派生双轴（审查：跳过）；无 runtime/真实模型测试（文档-only）；C3-2 Smoke blocked 仍成立。

审查：跳过 — 本轮未派生双轴子代理；文档-only，以 verify、1381/1381、gate 106、check:full exit0 为证，待复审。

```json issue-evidence
{
  "changes": [
    "docs/design/V0.2-SDK-SEAM.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "_backlog/issues/README.md",
    "_backlog/_archived/settled_issues/README.md"
  ],
  "criteria": [
    { "criterion": "AC-1 契约：文档含 BidPage/BidDisqualificationClause/ExtractBidDisqualificationClauses/DraftProposalSection 具名签名", "result": "pass", "evidence": "docs/design/V0.2-SDK-SEAM.md §1" },
    { "criterion": "AC-2 边界与评测：写明 pdf 排除/readImage false/pdf-page unsupported/10,240B/pruner 8192-4096-1024；声明级召回/忠实度/10KiB 分片；明确未实现", "result": "pass", "evidence": "docs/design/V0.2-SDK-SEAM.md §2-§4" },
    { "criterion": "AC-3 门禁：verify ok、1381/1381、check:full exit0", "result": "pass", "evidence": "verify ok；test 1381/1381；gate 106/35.0s；check:full exit0（tests 27.48s、interaction 17.0s、dist ok）" }
  ],
  "gates": [
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000 DIST_SMOKE_TIMEOUT_MS=240000 npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "本轮未派生双轴子代理；文档-only，无 runtime/真实模型测试",
    "V0.2 M3 实现/PDF 解析/10KiB 实测留 V0.2 卡；C3-2 Smoke blocked 仍成立"
  ]
}
```

## 关闭条件


- AC-1..AC-3 满足；归档本卡 → C3 结束，续 B1-余。
