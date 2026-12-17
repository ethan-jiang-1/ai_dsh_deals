---
name: requirements-synthesis
description: Organize confirmed requirements and evidence, compare approaches, and write a supported conclusion, acceptance criteria, and closure conditions on the issue.
whenToUse: The card has enough information to compare approaches or reach an answer. Not implementation or scheduling.
---

# Organize the approach and conclusion

**Input:** the scoped card, confirmed answers, evidence, alternatives, constraints, and unresolved questions.
**Output:** a reconstructed decision with options, trade-offs, acceptance, and a clear next state.

## 1. Organize what is confirmed

Synthesize the confirmed result, scope, exclusions, failure/recovery cases, and unresolved items. Do not restate the whole conversation. Keep facts, assumptions, and recommendations visibly separate.

When comparing approaches, use the owning `docs/` contracts and Agent Notes. If an approach revives a previously rejected path, state which new condition makes it viable and plan to update the owning record. Use `codebase-design` if module interfaces or test seams need analysis; keep the result in the card.

## 2. Compare only real alternatives

List the candidates that were actually considered, why each was attractive, what it costs, and what evidence supports or rules it out. Prefer behavior and contracts over line-by-line implementation recipes.

## 3. Prepare the exit

If the conclusion is "do it now", write `## 验收标准` before moving to `待落地`. Details are in [validation-design](validation-design.md). Then record:

- `## 方案与取舍`
- `## 验收标准`
- `## 关闭条件`
- a `去向：` line (planned carrier allowed while active; live target at closure)

For "later", "do not do", or "merge into an existing conclusion", record the reason, the observable re-open condition if any, and the target; no hypothetical implementation criteria are required. Use [issue-to-note](issue-to-note.md) to pick the durable carrier.

Do not split a small problem into invented tickets. Candidate steps stay on the card; they are not an execution queue and not authorization.

**Done:** another session can reconstruct the intended result, chosen direction, rejected alternatives, and acceptance criteria from the card alone.
