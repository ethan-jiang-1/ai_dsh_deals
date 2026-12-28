---
name: requirements-elicitation
description: Clarify a vague request or an incomplete issue card, settle scope and open questions, and record the answers on the card.
whenToUse: A request has unclear scope, ambiguous terms, or requires a user decision before a safe judgment. Not implementation or scheduling.
---

# Clarify requirements

**Input:** the user's request or a named issue card, plus the scope the user authorized for deliberation.
**Output:** an issue card with confirmed answers, evidence, unresolved questions, and a clear next step.

## Ask only for what the agent cannot know

If you lack confidence in a requirements interpretation, a trade-off, or a recommendation, ask the human before settling it. Present what is already confirmed, what is uncertain, the effect of each choice, the evidence, and the specific confirmation needed. Offer a recommendation only when the evidence supports it. Silence is not approval; an explicit "use the recommendation" is approval.

Facts are the agent's job: inspect accessible code, docs, DSH behavior, or run a reversible probe. If evidence is missing or contradictory, say so and ask whether to investigate further, choose a direction, or accept an explicit assumption. A confirmed assumption is still an assumption, not a fact. Business goals, taste, acceptable risk, and authority boundaries need human judgment.

## Load the useful skills

When available, use `grilling` (relentless questioning of a plan/decision) and `domain-modeling` (sharpen terms, glossary, Agent Note discipline). Use their instructions, but write the result back into this repository's own containers — **NEVER create root `GLOSSARY.md` or `docs/adr/`** (blocked by `checks/rules/repo-layout.ts`); use `docs/GLOSSARY.md`, `notes/`, and `_backlog/issues/` instead. Before entering implementation, lock failure-path User Stories, `Out of Scope`, and pre-agreed public seams (with 1-line trade-off each).

## Probe unknowns before deciding (absorbed from `requirements-probes`)

| Unknown | Move | Returned evidence |
|---|---|---|
| External fact or version | `research` with primary sources | Cited answer, counterevidence, limits |
| Company data / private file shape | Read the actual authorized sample, or ask owner | Concrete file/schema example and constraints |
| Logic, state, or UI shape | Bounded `prototype` on one design question | Runnable artifact + observed behavior (human taste verified separately) |
| Human knowledge / business risk | `ask_user_question` / short questionnaire | Attributed answers, not guessed preferences |

Verify every load-bearing claim against installed DSH docs/source or an isolated probe — never rely on memory or web prose alone for local DSH behavior. Short findings return to the card; longer evidence goes under [research](../research/README.md).

## Synthesize options & prepare the exit (absorbed from `requirements-synthesis`)

Compare only real alternatives actually considered (why attractive, cost, evidence for/against), keeping facts, assumptions, and recommendations visibly separate. When `结论倾向` is `现在做`, fill before moving to `待落地`:
- `## 方案与取舍` (including `Out of Scope` and pre-agreed public seams)
- `## 验收标准` (per [validation-design](validation-design.md))
- `## 关闭条件`
- `去向：` line (via [issue-to-note](issue-to-note.md))

## Record the result

- Put the problem, scope, exclusions, current facts, assumptions, and open questions on the issue card.
- Record confirmed answers as answers, not conclusions the agent inferred.
- Move the card to `等人拍板` when the next step is a user decision; otherwise keep it `推敲中`.
- Do not split a small problem into invented tickets; candidate steps are not authorization.

**Done:** another agent can reconstruct the intended result, scope, chosen direction, rejected alternatives, and acceptance criteria from the card alone, and every remaining unknown has a named owner or question.
