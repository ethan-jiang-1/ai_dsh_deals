---
name: bug-to-fix
description: Fix one or a batch of defects in this repo from 排查中 to 已修, choosing the real DSH boundary, proving red/green, and adding a guard.
whenToUse: A deferred bug card exists and the work is to diagnose and fix it in this repository. Not for in-scope fixes that need no card.
---

# Fix a DSH plugin defect: boundary first, evidence before state

**Input:** one or more active bug cards (`_backlog/bugs/BUG-<NNN>-<slug>.md`) with symptom and severity.
**Output:** the fix in the tree, a `json fix-evidence` block per card, a permanent guard at the same boundary, and the archived `已修` card(s).

## 0. Why boundary first

This repo has several real surfaces. A fix can be green in the engine and broken in a DSH-hosted tool, or green in tests and broken at installation. The first question is which surface owns the failure and what is the lowest real boundary that can see it.

## 1. Surfaces and lowest boundaries

| Surface | First owner | Lowest real boundary | Typical false green |
|---|---|---|---|
| Data contract / engine (`packages/dsh-deals-butler/src`) | pure modules + tests | deterministic behavior via `pnpm test` | testing a helper but not the engine entry |
| Host tools (`packages/dsh-deals-butler/src/tools/index.ts`, `packages/dsh-deals-butler/src/tools/tooling.ts`) | DSH tool registration + execution | registered and executed through a real or faithful DSH tool host | calling the execute function directly without registration |
| Preset / skills ([presets/deals.patch.yml](../../packages/dsh-deals-butler/presets/deals.patch.yml) + [presets/deals/skills/](../../packages/dsh-deals-butler/presets/deals/skills/)) | real preset mounting with the 生意管家 preset | YAML parses but plugin does not activate |
| Client panel ([src/client/index.ts](../../packages/dsh-deals-butler/src/client/index.ts)) | client module + slots | real client module load and slot registration; rendered check only when browser control exists | node syntax check as proof of rendering |
| Bundle installation / DSH version | package manifest + profile | `plugin_manager` install result and actual activation | local import works but package refuses to install |
| DSH behavior / mechanism | installed DSH docs/source | read the running version; use `cordis_inspect` where available | assuming global `dsh` or remembered API |

Do not patch the DSH installation; it is external and read-only for this repo. If the defect is in DSH itself, record the seam and the blocked step.

## 1.5 Batch selection: one change carries every bug it honestly can

Before picking a defect, read the active bug index and look for a group: same root cause, same `牵出的失败类`, same owning mechanism or adjacent surface, and one fix plus guard can cover them. Fix the group in one change — the more cards the change can honestly carry, the better. Every card still keeps its own reproducer, root cause, criterion and `json fix-evidence`; link siblings in `## 牵出的失败类` and share one evidence set only where the criteria overlap. Split commits by `mistakeClass` and run the multi-card `interrogate` review required below. P1/P2 self-authorization and every touch-surface limit remain per card. When no defect shares the mechanism, fix it alone; never pad a batch with unrelated cards.

### Review throughput: widen the wave, parallelize the read-only review

A per-card `red → green → interrogate → fix → re-review` loop is the main wall-clock cost on a large backlog. When many cards remain, group them by owning surface into wide waves (e.g. 4 parallel implementation groups), run the independent read-only `interrogate` reviewers for those groups in parallel, and merge the wave once. Keep whole-file ownership disjoint between parallel implementers to avoid concurrent-edit loss; assign shared files explicitly.

A reviewer round **blocks only on P0/P1**. P2 findings are written down (card/backlog note or follow-up) and do not trigger another work-review cycle in the same wave. Reserve a second round for a genuinely blocking P0/P1, and hand the reviewer only the blocking scope. Do not serialize small per-card reviews when the same surface and evidence set can carry a wider batch.

## 2. Triage

Write on the card: severity, surface/boundary, DSH invariant at stake (fail-loud, model-visible ⟺ logged, registrations are effects, read-only), authorization, and the reproducible path. P0 or any fix touching the entry chain, gates/acceptance contract, docs contract, public behavior, or a recorded decision goes to `等人拍板`.

## 3. Reproduce and root-cause

Reproduce at the boundary, not just the function. Capture the real command/entry and exit. Root cause is a hypothesis until confirmed by a trace, experiment, or contrast. If disproved, keep the withdrawn hypothesis on the card.

## 4. Class decision and fix criteria

Decide whether this is an instance fix or a class fix. Write `## 修复判据` with the reproducer, at least one adjacent variant for a class fix, and a negative/complementary state. A criterion that only checks the exact reported string is a regression test, not a class criterion.

When the card reaches `修复就绪` with a filled `## 修复判据`, a P1/P2 repair may be authorized by the card within the [AGENTS.md operation-permission matrix](../../AGENTS.md#操作权限矩阵). Anything the matrix reserves for the user—including P0 and excluded surfaces—waits for the user. Immediate in-scope fixes inside an already user-authorized task need no card; the card channel is for deferred fixes without other authorization.

## 5. Red, green, guard (L1 → L5 hierarchy & 2-strike circuit breaker)

1. Make the criterion fail at the same boundary (pre-agreed public seam with 1-line trade-off) for the right reason (exit ≠ 0).
2. Fix the owning mechanism at the **highest viable leverage layer**: **L1** architecture/type/boundary redesign → **L2** compiler/AST/CI/runtime gate → **L3** behavior/E2E guard → **L4** blinded LLM eval probe → **L5** prompt/doc rule.
3. **2-strike premise-attack circuit breaker:** if the same `mistakeClass` has already appeared ≥ 2 times (check `pnpm bug:stats --all` or `bug:new --mistake-class` warning), **do NOT write patch #3**. Write down the shared hidden premise in one sentence, run a falsifying observation, and redesign at **L1 or L2** (architecture/type boundary OR deterministic AST/CI gate; if it touches authorization-matrix surfaces, stop at `等人拍板`).
4. Add a permanent guard at the same boundary. Follow the **Two-Edit Ruler**: assert observable contract/behavior rather than private implementation trivia (source regexes, line numbers) so behavior-preserving refactors never break the guard. Use `{ "notMechanizable": "...", "trigger": "..." }` only when a durable mechanism truly cannot exist.
5. Put the pieces into the card's `json fix-evidence` block: `changes`, `red` (`exit ≠ 0`), `green` (`exit === 0`), `guard`, plus (for cards with `opened >= 2026-12-23`) `mistakeClass` (kebab-case), `leverageLayer` (`L1`–`L5`), and `whyHigherLayerFailed` (required when `leverageLayer` is `L3`–`L5`; name the specific constraint and which decision it changed — no generic slogans).
6. **Ban mega-commits & require Two-Axis Review:** fix batches should be split into small atomic commits per `mistakeClass` (never 50+ bug mega-commits). Every P0/P1 fix and multi-card batch must pass Fresh-Context `Spec ∥ Standards` Two-Axis Review (reading `CODING_STANDARDS.md`) plus non-implementer `interrogate` evidence (exact failing command + real output; `no verified findings` is valid) before closeout.

## 6. Close

Put `审查：通过 — <reviewer/date/scope>` or `审查：跳过 — <reason>` in `## 修复落地`; a skipped review is not `verified`. Fill the card's `去向` line when entering `修复落地`: `去向：none`, or `去向：implemented — [Agent Note](...)` with a live Agent Note link.

The disposition is a Note qualification decision, not a severity or size decision. Follow the DSH Agent Note admission rule in [notes/README.md](../../notes/README.md#什么时候写): add or update an Agent Note only for lasting decision rationale that code, tests, and existing documentation do not explain; mechanical or local edits (including local UI presentation/interaction adjustments) are exempt. A fix that merely restores an existing contract/docs rule usually has `去向：none`; a fix that establishes a durable rule or real trade-off may need `notes/implemented/bug-fix/...`. Before writing, run the replacement check in [notes/AGENTS.md](../../notes/AGENTS.md) (update the existing owner Note, do not duplicate, never edit a Note into a different decision, and check supersession). If a Note is written or updated, link it from the card.

Then run `pnpm bug:archive <BUG-ID>` for every card in the batch (it refuses leftover `knownBug('<BUG-ID>')` references, runs `git mv` to `_archived/fixed_bugs/`, updates the archive index, refreshes `_backlog/bugs/README.md`, and checks `backlog:verify`). A batch is closed only when all its cards are archived; partial archiving leaves the batch open. Each card has one path only: it is a move, not a copy. Do not keep a duplicate in `_backlog/bugs/`, a stale row in the active table, or an archived-card summary row in the active bug index; the archive index is the only archive list. The active bug index may link only to active cards (checked by `pnpm backlog:verify`). New recurrence = a new card referencing the old one; never reopen a fixed card.

The `修复就绪` guard requires non-empty `## 复现`, `## 根因`, `## 修法`, `## 牵出的失败类`, `## 修复判据` and an `授权：` line. `修复落地`/`已修` require `## 修复落地`, a valid `去向` line (`none` or `implemented — [Agent Note](...)`), and `json fix-evidence`; `已修` also requires a `审查：` line. `pnpm backlog:verify` checks shape, not whether the root cause or evidence is true.

**Done:** the bug(s) are reproduced at the real boundary, fixed, guarded, and archived with usable evidence.

## 7. Batch Retro (absorbed from `retro`)

When a batch exposes ≥3 defects, any P0/P1 escapes a green gate, or the same `mistakeClass` recurs, write one short batch Retro under `_backlog/research/<slug>/` (not one postmortem per bug):
1. **Gather counts** from card `## 根因`, `## 牵出的失败类`, `fix-evidence`, source, and severity — plus what gates actually ran and were green.
2. **Cluster by escape mechanism** (which contract/gate/test should have caught it and why it stayed silent), not by directory or severity.
3. **Acknowledge working defenses** and assign every actionable prevention item an owner (`issue`, `bug`, `Agent Note`, or explicit "do not do + reason/trigger" — never leave "be careful next time").
4. **Revisit prior Retro items** (landed / pending / falsified + evidence) and archive the research topic once all consumers close.
