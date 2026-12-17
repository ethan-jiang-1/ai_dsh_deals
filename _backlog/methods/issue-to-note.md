---
name: issue-to-note
description: Choose the durable carrier for a confirmed issue conclusion, record one 去向 line, and close the card when its conditions are met.
whenToUse: An issue or bug has a confirmed conclusion and needs a durable home, or is ready to close.
---

# Choose the durable carrier

**Input:** a confirmed conclusion on a scoped card, its evidence, and, for implemented decisions, the acceptance criteria.
**Output:** one `去向：<value> — <target>` line, the durable artifact (if any), and a closed/archived card when its conditions are met.

## 1. Which mode?

- **Decision-only:** the conclusion is the deliverable. Close at conclusion.
- **Implementation-bound:** the conclusion authorizes a change. The issue moves to `待落地` when ready and stays active until the change lands; at delivery the durable carrier and card close in the same change. `待落地` is readiness, not authorization.
- **Review-bound:** the conclusion needs explicit review before implementation. A proposed record is enough; the card may close when that record exists.

Before `proposed` or `implemented`, the card needs testable acceptance criteria. If they are missing or untestable, fix that first.

## 2. Choose where the durable decision lives

This repo uses DSH-native Agent Notes. Use:

- `notes/implemented/<class>/yyyy-mm-dd-topic.md` — a hard-to-reverse decision that was a real trade-off and would surprise a future reader without context. Put the rationale, alternatives actually rejected, consequences, and verification in it. Before implementation, the proposed record lives under `notes/proposed/`.
- `docs/GLOSSARY.md` — a settled domain term or anti-term. Keep implementation details out.
- the owning `docs/*.md` — an active contract, runbook, or operational rule that future work will read.
- `none` — a mechanical or local issue whose conclusion is already captured by code, tests, or the issue itself.

Do not write an Agent Note for every issue. The admission test is marginal value, a rule rather than an inventory, and a named surface that will read it. Link the card from the durable artifact only when the context is still useful; do not copy the discussion.

## 3. Record and close

- Put the `去向` line on the card. Values: `none`, `rejected`, `proposed`, `implemented`, `deferred`.
- For `implemented`, wait until the change lands; carrier and card close in the same change.
- Set `可关闭：是` only when the conditions are met, then `git mv` to the matching archive pool and update both indexes.
- If the conclusion was "later", record the observable re-open condition; if "not doing", record the reason and scope.
- If the conclusion was `并入已有`, use `去向：proposed — <live link to the target card/research>` or `none` when only a merge record remains; the target must be a live link, and no separate ledger is created.
- If the issue resulted in an Agent Note/GLOSSARY/docs change, link it from the card and ensure the card's evidence points to the actual verification.

**Done:** a future reader can start from the card or the carrier and find the decision, the alternatives that died, and the evidence — without the original conversation.
