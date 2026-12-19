---
name: validation-design
description: Turn confirmed requirements into observable acceptance criteria and a realistic evidence route before implementation.
whenToUse: Requirements are confirmed and the card needs to state what "done" means. Deferral, rejection, and existing conclusions do not need an implementation matrix.
---

# Design acceptance before implementation

**Input:** a scoped issue with confirmed behavior, constraints, alternatives, failures/recovery, and explicit out-of-scope.
**Output:** a non-empty `## 验收标准` on the issue that names behavior, class, input/state, pass/fail signal, and evidence owner.

Do not invent acceptance criteria for an uncertain product choice. Expose the uncertainty and ask the human. Technical evidence selection is the agent's job once the behavior is confirmed.

Feature / 行为改动的输入/状态列先从 [逃逸面清单](escape-surface.md) 的六格来：合同、状态、边界、多出口、信任边界、漂移；不适用的格写理由。收口前还要有非实现者的 `## 反例走查`。

## 1. Partition the behavior

Classify every load-bearing behavior:

- **Deterministic logic:** parsing, state, business rules, arithmetic, evidence checks.
- **Model behavior:** explanation, prioritization, dialogue, ability to follow skills, refusal to fabricate.
- **Orchestration:** DSH bundles, presets, tools, client slots, scheduling, installation.

Do not use one end-to-end demo as proof for all three. A plan may have no model-behavior criterion; do not invent an eval. Model behavior is not proven by a unit test or by reading a prompt.

## 2. Write criteria in a table

Put the criteria under `## 验收标准` on the issue. For a small scope a short bullet list is enough. For larger scopes use one row per behavior:

| Field | What to record |
|---|---|
| Behavior | User-observable result and requirement it traces to |
| Class | Deterministic logic, model behavior, or orchestration |
| Input/state | Representative input and complementary state (missing, invalid, empty, conflicting) |
| Pass/fail signal | Observable assertion, expected value source, and failure signal |
| Evidence owner | The command/test/manual observation that can prove it (or "none exists; reading protocol needed") |
| Not proved | What this evidence cannot establish |

Negative and recovery states matter: missing files must be reported, not defaulted; unknown evidence must not be promoted to a finding; a missing permission must fail closed.

## 3. Keep human and technical judges separate

Business acceptance (worth, taste, risk tolerance, authority) belongs to the user. Technical evidence (tests, verification, installed behavior) belongs to the agent. A green test does not approve a product decision.

**Done:** every criterion names a real evidence owner from [validation-evidence](validation-evidence.md); no criterion depends only on the word "verified" or on the model saying it succeeded.
