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

When available, use `grilling` (relentless questioning of a plan/decision) and `domain-modeling` (sharpen terms, glossary, Agent Note discipline). Use their instructions, but write the result back into this repository's issue card rather than creating a tracker, BRD, or parallel document.

## Record the result

- Put the problem, scope, exclusions, current facts, assumptions, and open questions on the issue card.
- Record confirmed answers as answers, not conclusions the agent inferred.
- Move the card to `等人拍板` when the next step is a user decision; otherwise keep it `推敲中`.
- Do not write an implementation plan just because a question was answered. Use [requirements-synthesis](requirements-synthesis.md) when enough is known.

**Done:** another agent can reconstruct the intended result, scope, and constraints from the card without the conversation, and every remaining unknown has a named owner or a specific question.
