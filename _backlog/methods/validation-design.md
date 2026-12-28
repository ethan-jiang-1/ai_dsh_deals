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

### Boundary claims need the equality point and the red proof

For threshold, range, date or ranking logic, name the equality point and both sides in the criterion (e.g. `grossMarginBps === floorMarginBps` is a different verdict from being one basis point below it). A green test proves only the value you tried: when claiming a boundary is covered, prove the oracle can fail by flipping the guarded comparison once — watch the named test go red, restore, then green. The standing canary is `pnpm test:teeth` (`checks/test-teeth.ts`); a green `pnpm test` alone is not evidence that the boundary test would have gone red.

## 3. Route to real evidence owners (absorbed from `validation-evidence`)

| Behavior | Evidence route | Proves | Does not prove |
|---|---|---|---|
| Engine arithmetic, parsing, risk rules, evidence checks | Focused `node --test`, then `pnpm test` | Exercised deterministic behavior and contract | DSH mounting, model behavior, browser rendering |
| Repository shape, manifests, links, backlog structure | `pnpm verify` / `pnpm backlog:verify` | Registered mechanical checks and fixtures | Semantic sufficiency of the checks |
| Bundle/preset/tool visibility | `pnpm harness:doctor` + `pnpm probe:harness` (isolated temp `DSH_HOME`) | Installed package, preset activation, tool visibility in that scope | Rendered client behavior, model judgment quality |
| Client panel UI & browser invariants | `pnpm probe:page`, `pnpm probe:page:states`, `pnpm probe:v2`, `pnpm probe:ledger-refresh`, `pnpm probe:invariants`, `pnpm e2e:run` | Page load, DOM state, API 200, physics/contrast invariants, zero console/runtime errors | Visual aesthetics, layout polish, human usability |
| Model behavior | Isolated preset session (`pnpm probe:behavior-eval:live` + offline `--self-check`) | What reached the model/output in that scenario | General reliability from one run |
| Backlog card quality | Human review / card evidence links | Quality judgment itself | Implementation acceptance |

When no owner exists, name a reading protocol (assertion object, input/state, inspectable command/file, limitation) rather than disguising a missing test as a screenshot.

## 4. Machine judgment shape (absorbed from `judgment-design`)

Whenever adding/modifying a gate, status derivation, or check over free-form input, record `## 判据形状` before coding: **Authority** (single structured writer), **Readers** (who acts on it), **Bad inputs** (missing/invalid/contradictory → red or explicit unknown, never a plausible default), **Legacy exit** (removal condition, no open-ended grandfathering), and **Proof** (mutation matrix covering canonical, missing, malformed, contradictory, legacy, adversarial).

## 5. Judge delivery & EVOI track (absorbed from `validation-judgment`)

Re-run the stated command or inspect the retained artifact at the stated baseline. Record **pass / fail / blocked / human-pending** per criterion, keeping Contract/Spec, Technical evidence, and Human product judgment separate.
- **L0 red-blue debate generates hypotheses, never proof.** Verify against installed DSH source, deterministic probes, or real session logs.
- **Deterministic structure/contract defects** → L1 architecture/single-owner or L2 AST/contract gates.
- **Probabilistic prompt/skill edits** → require improvement evidence (or explicit opt-in `non-inferiority` ablation) before cutting live guardrails.
- **Refuted shortcuts** → persist in `notes/rejected/` with explicit restart conditions.

**Done:** every criterion names a real evidence owner, has a clear pass/fail/blocked/human-pending result, and no criterion depends only on the word "verified" or on a model's self-report.
