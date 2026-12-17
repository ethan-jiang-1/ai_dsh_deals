---
name: judgment-design
description: Design a machine judgment over prose or free-form input and prove what happens on missing, invalid, or contradictory input.
whenToUse: A change adds or modifies a gate, status derivation, audit, evidence check, or other machine decision over free-form input. Not pure arithmetic or closed enums with a fixed writer.
---

# Design a judgment before implementing it

If the decision comes from a keyword list, a regex over prose, or "take the last / most likely one", this method applies.

**Input:** a scoped change that introduces or modifies a judgment.
**Output:** a filled `## 判据形状` on the card, a mutation matrix, and a decision on the legacy form.

## 1. Fill four cells and one proof

| Cell | Question | Bad answer |
|---|---|---|
| **Authority** | Who writes this fact, and in what structured form (JSON field, session event, file field)? | "the model writes it in prose" — prose is not an authority |
| **Readers** | Which gate/UI/audit reads it, and what decision does it make? | "everyone reads the markdown" — no single reader |
| **Bad inputs** | What happens when it is missing, invalid, or contradictory? | "fall back to the most plausible" — that is the bug |
| **Legacy exit** | How does the old form leave, and what deletes it? | "keep the old path forever" |
| **Proof** | Where is the mutation matrix / invariant test? | "there is a test for this example" |

Missing, invalid, or contradictory input must produce red or an explicit unknown. Never a plausible default. One authority writes each fact; if two writers can produce it, the design is not ready.

Prose may be a human-readable copy. The judgment may cross-check it, but a disagreement is evidence or red, not a tie-break.

## 2. Write the mutation matrix before the parser

The matrix is the input space, not a list of examples. Cover at least:

- the canonical case;
- missing input;
- malformed/unknown forms;
- contradictory writers;
- the previous (legacy) form;
- a deliberately adversarial case that should not be silently accepted.

For this repo, examples include: an evidence source that no longer contains the quoted text, a snapshot with a missing opportunity, a numeric column with a blank or "待定", or a rule value with the wrong type. These should produce a stated unknown or error, not a fabricated number.

## 3. Leave the legacy path with a deletion condition

If a previous form must remain readable for a season, name the reader, the migration/compatibility rule, and the condition under which it is removed. Do not add an open-ended "grandfather" exemption.

**Done:** the authority, readers, bad-input behavior, legacy exit, and invariant test are all named on the card; implementation can start without deciding these ad hoc.
