---
name: issue-to-note
description: Choose the durable carrier for a confirmed issue conclusion, record one 去向 line, and close the card when its conditions are met.
whenToUse: An issue or bug has a confirmed conclusion and needs a durable home, or is ready to close.
---

# Choose the durable carrier

**Input:** a confirmed conclusion on a scoped card, its evidence, and, for implemented decisions, the acceptance criteria.
**Output:** one `去向：<value> — <target>` line, the durable artifact (if any), and a closed/archived card when its conditions are met.

## 1. Mode

- **Decision-only:** conclusion is the deliverable; close at conclusion.
- **Implementation-bound:** `待落地` is readiness, not authorization; keep active until the change lands, then close carrier + card together.
- **Review-bound:** needs explicit review before implementation — a proposed record is enough to close.

Before `proposed`/`implemented` the card needs testable acceptance criteria; if missing, fix that first.

## 2. Where the durable decision lives

- `notes/implemented/<class>/yyyy-mm-dd-topic.md` — hard-to-reverse decision with a real trade-off that a future reader would not understand without context. Include rationale, rejected alternatives, consequences, verification. Proposed records belong in `notes/proposed/`.
- `docs/GLOSSARY.md` — settled domain term/anti-term (no implementation detail).
- owning `docs/*.md` — active contract/runbook/operational rule.
- `none` — mechanical/local issue already captured by code, tests or the card.

Do not write an Agent Note for every issue: admission = marginal value + rule (not inventory) + named reader. Link the card from the carrier only when useful; don't copy discussion.

## 3. Record and close

- Card line `去向` ∈ `none`, `rejected`, `proposed`, `implemented`, `deferred`.
- For `implemented`: wait until the change lands; carrier + card close in the same change.
- Set `可关闭：是` only when conditions are met; `git mv` to the matching archive pool and update both indexes.
- `later`: record an observable re-open condition. `not doing`: record why and scope.
- `并入已有`: `去向：proposed — <live link>` (or `none` if only a merge record remains); target must be a live link.
- If an Agent Note/GLOSSARY/docs changed, link it from the card and point evidence to the real verification.

**Done:** a future reader finds the decision, dead alternatives and evidence from the card or carrier without the conversation.
