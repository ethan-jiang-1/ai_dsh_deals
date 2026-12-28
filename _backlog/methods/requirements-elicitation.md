---
name: requirements-elicitation
description: Clarify a vague request or an incomplete issue card, settle scope and open questions, and record the answers on the card.
whenToUse: A request has unclear scope, ambiguous terms, or requires a user decision before a safe judgment. Not implementation or scheduling.
---

# Clarify requirements

**Input:** the user's request or a named issue card, plus the authorized deliberation scope.
**Output:** an issue card with confirmed answers, evidence, unresolved questions and a next step.

## Ask only what the agent cannot know

Ask the human before settling a requirements interpretation, trade-off or recommendation. Present what's confirmed, what's uncertain, each choice's effect, evidence, and the specific confirmation needed. Recommend only when evidence supports it; silence is not approval. Facts (code/docs/DSH behavior/reversible probes) are the agent's job. A confirmed assumption is still an assumption. Business goals, taste, acceptable risk and authority boundaries are human judgment.

## Load the useful skills

Use `grilling` and `domain-modeling` when available, but write results into this repo's containers — **NEVER create root `GLOSSARY.md` or `docs/adr/`** (blocked by `checks/rules/repo-layout.ts`); use `docs/GLOSSARY.md`, `notes/` and `_backlog/issues/`. Before implementation, lock failure-path User Stories, Out of Scope and pre-agreed public seams.

## Probe unknowns before deciding

| Unknown | Move | Evidence returned |
|---|---|---|
| External fact/version | `research` with primary sources | Cited answer, counterevidence, limits |
| Company data/private shape | Read authorized sample or ask owner | Concrete schema/example + constraints |
| Logic/state/UI shape | Bounded `prototype` on one question | Runnable artifact + observed behavior |
| Human knowledge/risk | `ask_user_question` / short questionnaire | Attributed answers, not guesses |

Verify every load-bearing claim against installed DSH docs/source or isolated probe; don't trust memory or web prose for local DSH behavior. Short findings → card; long evidence → [research](../research/README.md).

## Synthesize options & prepare exit

Compare only real alternatives (why attractive, cost, evidence for/against); keep facts, assumptions and recommendations separate. When `结论倾向` is `现在做`, fill:
- `## 方案与取舍` (with `Out of Scope` and pre-agreed public seams)
- `## 验收标准` (per [validation-design](validation-design.md))
- `## 关闭条件`
- `去向：` (via [issue-to-note](issue-to-note.md))

## Record

- Put problem, scope, exclusions, facts, assumptions and open questions on the card; confirmed answers stay labelled as answers.
- Move to `等人拍板` when next is a user decision; otherwise keep `推敲中`.
- Don't split a small problem into invented tickets; candidate steps are not authorization.

**Done:** another agent can reconstruct intended result, scope, chosen direction, rejected alternatives and acceptance criteria from the card alone.
