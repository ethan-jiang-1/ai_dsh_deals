---
name: validation-design
description: Design acceptance before implementation; route each criterion to a real evidence owner and a falsifiable judgment shape.
whenToUse: Writing acceptance criteria, choosing evidence routes, or designing a machine judgment for a feature/bug fix.
---

# Design acceptance before implementation

**Input:** a proposed behavior/feature/bug fix.
**Output:** numbered criteria, evidence owners per criterion, and a judgment shape that can fail for the right reason.

Do not invent acceptance criteria for an uncertain product choice: expose the uncertainty and ask the human. Negative/recovery states matter: missing files must be reported not defaulted; **unknown evidence must not be promoted to a finding; a missing permission must fail closed**. Feature/行为改动的输入/状态列先从 [逃逸面清单](escape-surface.md) 六格来；不适用格写理由，收口前还要有非实现者的 `## 反例走查`。

## 1. Partition the behavior

Split into: normal path, failure/degraded path, boundary/adjacent variants, cross-exit consistency, trust boundary, drift/staleness. For a bug fix include the exact reproducer + at least one adjacent variant + a negative/complementary state.

## 2. Write criteria in a table

Each numbered criterion says the observable result (not implementation): `criterion | evidence owner | pass oracle`. Keep human-only criteria as `human-pending`. Make negative/blocked states explicit; "does not crash" is not enough.

## 3. Route to real evidence owners

| Claim | Real evidence |
|---|---|
| engine/数值/规则 | deterministic test through the owning public seam + boundary equality (`<` vs `<=`) & mutation teeth (`pnpm test:teeth`) |
| tool/host/路由 | registered tool or Host route via a faithful host harness (strict schema `additionalProperties: false`, CSRF/auth negative paths) |
| page/交互 | real browser probe + checklist for taste/visuals |
| model behavior/skill | 3-tier split: Tier 1 mechanical invariants in real preset session, Tier 2 cross-vendor rubric, Tier 3 human taste; `--self-check` is synthetic unit-check only, never live evidence |
| repo shape/contract | verify rules and their negative mutations |

Run the strongest layer that actually sees the failure. A lower-level green is not proof of a higher-level claim. If a surface was not run, write unverified; when no owner exists, name a **reading protocol** (assertion object, input/state, inspectable command/file, limitation) instead of disguising a missing test as a screenshot.

## 4. Machine judgment shape

For each criterion choose: assertion/test, AST/gate, E2E probe, or human judgment. Prefer observable behavior/output over private implementation; a source regex or line number fails Two-Edit Ruler. For evaluator/judge designs record inputs, expected goldens, failure modes and how false green is detected. A criterion that only matches the reported string is a regression test, not a class criterion.

## 5. Judge delivery & EVOI

Record per criterion pass/fail/blocked/human-pending with exit code/evidence. For expensive verification choose EVOI: the cheapest test that can falsify the riskiest assumption first. **L0 red-blue debate generates hypotheses, never proof**; deterministic structural defects → L1/L2 gates; probabilistic prompt/skill edits need improvement evidence (or opt-in non-inferiority ablation) before cutting live guardrails. Unrun/unprovable surfaces stay visible.

### 判据形状（gate/判定/自由文本检查）

先写：**Authority**（单结构化写者）、**Readers**（谁据此行动）、**Bad inputs**（缺失/非法/矛盾 → 红或显式未知）、**Legacy exit**（移除条件，无开放式 grandfathering）、**Proof**（变异矩阵覆盖正常/缺失/畸形/矛盾/遗留/对抗）。
