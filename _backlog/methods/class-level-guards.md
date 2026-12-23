---
name: class-level-guards
description: Turn a discovered defect into a guard that catches the whole input class, not just the reported example.
whenToUse: A bug is fixed and adjacent variants should fail too; a parser, evidence check, arithmetic rule, state machine, or DSH boundary is added or repaired. Not for one-off arithmetic or a single closed-enum case.
---

# Turn a fix into a class-level guard

A guard is **class-level** only when:

1. its assertion has an implicit ∀ over a family of inputs;
2. the variant family comes from the same fact in different forms, readers, or moments — not random strings; and
3. a named nearby variant (not the reported one) can be made red.

If these do not hold, it is an instance test; that is still useful, but do not call it class-level.

## Reusable guard shapes

- **Invariant over generated cases:** property tests/fuzzers over the legal data contract (e.g., cents/bps arithmetic never drifts, margin never depends on display formatting).
- **Same fact, two forms:** parse → write → parse round-trip; CSV and JSON normalization produce the same canonical record.
- **Two readers agree:** the UI and the agent tools show the same judgment for the same snapshot; if one reads a cheaper source, a disagreement is red.
- **Adversarial dual:** for every accept case, a near-miss form (missing source file, expired snapshot, malformed percent) must be rejected or downgraded to unknown.
- **Replay/recovery:** a session/snapshot replayed from disk reaches the same conclusion as the live result, not a plausible substitute.
- **Real-boundary guard:** when the bug was visible only in DSH mounting, install, or a browser, the guard must run at that boundary. A pure-function test cannot guard an activation defect.

## Cost control & leverage hierarchy

- **Prefer higher leverage first:** L1 (make illegal state unrepresentable) → L2 (AST/lint/runtime gate with AI-friendly fix guidance & ratchet) → L3 (invariant/contract test) → L4 (blinded eval for LLM behavior) → L5 (prose last). If you stop at L3–L5, record why higher layers failed.
- **2-strike circuit breaker:** if a `mistakeClass` recurs ≥ 2 times, stop patching instances; write down the broken premise and escalate to L1/L2 redesign.
- One guard per failure class, not per reported symptom.
- Start with the cheapest boundary that truly sees the failure; add a more expensive one only if the cheap one cannot see the class.
- A guard that can never fail for a legal input is decoration. Keep a negative control.
- Record the guard path in the bug card's `fix-evidence.guard`; if a durable guard is impossible, record `notMechanizable` and a concrete trigger to revisit.

For this repository, class guards typically belong next to the deterministic engine tests (`tests/`) or in the repo verification scripts. DSH mounting behavior must be guarded at an actual installation/session boundary when one is available; otherwise say so, do not fake it with a unit test.
