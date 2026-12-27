---
name: validation-judgment
description: Judge an implemented change against its acceptance criteria, separating technical evidence, model evidence, and human product judgment.
whenToUse: Implementation claims completion and the acceptance criteria plus evidence are available.
---

# Judge delivery against the plan

**Input:** the card with confirmed acceptance criteria, the implementation diff or fixed point, the evidence, and any named human judgment.
**Output:** one result per criterion — pass, fail, blocked, or human judgment pending — recorded on the existing card/delivery record.

## 1. Check the evidence, not the claim

Re-run the stated command or inspect the retained artifact at the stated baseline. Confirm that:

- the evidence exercises the named behavior and input/state;
- the pass signal is independent of the implementation and can catch the stated failure;
- the negative, recovery, or complementary state was covered where required;
- the result belongs to the correct owner and does not claim more than that owner proves;
- model-visible results come from a real request/session observation, while human-quality claims remain explicitly human;
- a technical green is not promoted to product-value acceptance.

A missing command, stale artifact, or unsupported interpretation is **blocked**, not pass. An unrun human step is **human judgment pending**.

## 2. Keep the judgment axes separate

When applicable report:

- **Contract/spec:** does the delivered behavior match the confirmed plan, failures, recovery, and out of scope?
- **Technical evidence:** what the commands actually showed, including not-run or blocked items.
- **Human product judgment:** worth, acceptable risk, and authority — only the user can answer.

Do not reopen settled requirements because implementation was inconvenient. If a criterion exposes genuine ambiguity, stop that row and return to the requirements chain.

## 3. Follow failures to their owner

A failed criterion becomes a bug or a follow-up under the existing owner; it does not create a second validation queue. A pass does not automatically authorize merge, release, or product acceptance. Record skipped reviews and why; never write a skip as verified.

**Done:** every criterion has a result and an evidence pointer; unresolved items are visible and not hidden by a clean code diff.

## 4. EVOI graded verification & L0 adversarial boundary

- **L0 red-blue debate generates hypotheses, never proof.** Before accepting any claim about runtime APIs, prompt behavior, or defect severity, verify against primary source (`vendor`/installed DSH), deterministic probes, or real session logs.
- **Route by EVOI track:**
  - *Deterministic structure/contract defects* → fix via L1 architecture/single-owner or L2 AST/contract gates (zero probabilistic guesswork).
  - *Probabilistic prompt/skill edits* → require evidence of improvement (or explicit opt-in `non-inferiority` ablation with `minSamples` and zero negative flips) before cutting or weakening live guardrails.
  - *Refuted "tidy shortcuts"* → persist in `notes/rejected/` with explicit restart conditions instead of repeating the debate.
