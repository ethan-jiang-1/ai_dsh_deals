---
name: bug-to-fix
description: Fix one or a batch of defects in this repo from 排查中 to 已修, choosing the real DSH boundary, proving red/green, and adding a guard.
whenToUse: A deferred bug card exists and the work is to diagnose and fix it in this repository. Not for in-scope fixes that need no card.
---

# Fix a DSH plugin defect: boundary first, evidence before state

**Input:** active bug card(s) `_backlog/bugs/BUG-<NNN>-<slug>.md` with symptom + severity.
**Output:** fix, `json fix-evidence` per card, permanent guard at the same boundary, archived `已修` card(s).

## 0–1. Surfaces and lowest boundaries

First ask which surface owns the failure and the lowest real boundary that sees it. Do not patch the DSH installation; if the defect is in DSH, record the seam and blocked step.

| Surface | Lowest real boundary |
|---|---|
| engine/data contract | deterministic behavior via `pnpm test` through the public seam |
| host tools | registered + executed tool through a real/faithful host |
| preset/skills | real preset mounting; YAML parse alone is not activation |
| client panel | client module load + slot registration; rendered check only when browser control exists |
| bundle install/DSH version | install result + actual activation; local import ≠ installable |
| DSH behavior | installed DSH docs/source of the running version; `cordis_inspect` when available |

## 1.5 Batch selection: one change carries every bug it honestly can

Before picking a defect read the active bug index for a group: same root cause, same 牵出的失败类, same owning mechanism or adjacent surface, one fix + guard can cover them. Fix the group in one change. Every card still keeps its own reproducer, root cause, criterion and `json fix-evidence`; link siblings and share evidence only where criteria overlap. Split commits by `mistakeClass`; run the multi-card review. P1/P2 self-authorization and touch-surface limits stay as in the [operation-permission matrix](../../AGENTS.md#操作权限矩阵).

**Review throughput:** group by surface into waves; parallel read-only reviews; keep file ownership disjoint. A reviewer round blocks only on P0/P1; P2 → written follow-up, not another cycle. Don't serialize small per-card reviews when one batch can carry the evidence.

## 2–4. Triage, reproduce, class decision

- **Triage:** severity, surface/boundary, invariant, authorization, reproducible path. P0 or anything touching gates/acceptance/docs/public behavior/recorded decisions → `等人拍板`.
- **Reproduce/root-cause:** at the boundary with the real command + exit. Root cause stays a hypothesis until trace/experiment/contrast confirms it; keep disproved hypotheses on the card.
- **Class fix:** write `## 修复判据` with reproducer + at least one adjacent variant + negative/complementary state. A card at `修复就绪` with filled criteria may authorize P1/P2 repairs in scope; P0/excluded surfaces wait.

## 5. Red, green, guard (L1 → L5; 2-strike breaker)

1. Make the criterion fail at the same boundary for the right reason (exit ≠ 0).
2. Fix at the **highest viable leverage layer**: **L1** architecture/type/boundary → **L2** compiler/AST/CI/runtime gate → **L3** behavior/E2E probe → **L4** blinded LLM eval → **L5** prompt/doc rule.
3. **2-strike premise breaker:** if the same `mistakeClass` already appeared ≥2 times (`pnpm bug:stats --all` or `--mistake-class` warning), do **not** write patch #3: state the shared hidden premise, run a falsifying observation, redesign at **L1/L2** (or stop at `等人拍板`).
4. Add a permanent guard at the same boundary; assert observable contract, not private trivia (Two-Edit Ruler). Use `{ "notMechanizable": "...", "trigger": "..." }` only when no durable mechanism can exist.
5. `json fix-evidence`: `changes`, `red` (exit≠0), `green` (exit=0), `guard`, plus (opened ≥2026-12-23) `mistakeClass`, `leverageLayer` (L1–L5), `whyHigherLayerFailed` for L3–L5.
6. Ban mega-commits: split per `mistakeClass`; every P0/P1 or multi-card batch passes Fresh-Context `Spec ∥ Standards` Two-Axis Review + non-implementer `interrogate` evidence.

## 6. Close

- Put `审查：通过 — <reviewer/date/scope>` or `审查：跳过 — <reason>` in `## 修复落地`; skipped review ≠ verified.
- `去向` line: `none` or `implemented — [Agent Note](...)`. Note qualification follows [notes/README.md](../../notes/README.md#什么时候写): only lasting decision rationale; mechanical/local edits exempt.
- Run `pnpm bug:archive <BUG-ID>` for every card in the batch (refuses residual `knownBug`, `git mv` to `_archived/fixed_bugs/`, updates archive index + `_backlog/bugs/README.md` + `backlog:verify`). Partial archive leaves the batch open; one path per card, no duplicate in active index.
- 修复就绪 guard: non-empty `## 复现`, `## 根因`, `## 修法`, `## 牵出的失败类`, `## 修复判据`, `授权：` line. 修复落地/已修: `## 修复落地`, valid `去向`, `json fix-evidence`; 已修 also `审查：` line. `pnpm backlog:verify` checks shape, not truth.

**Done:** bug(s) reproduced at the real boundary, fixed, guarded, archived with usable evidence.

## 7. Batch Retro (absorbed from `retro`)

When a batch exposes ≥3 defects, any P0/P1 escapes a green gate, or the same `mistakeClass` recurs, write one short batch Retro under `_backlog/research/<slug>/` (not per-bug postmortems): (1) gather counts from cards/fix-evidence/gates actually run; (2) cluster by escape mechanism, not directory/severity; (3) acknowledge defenses and give every actionable item an owner (issue/bug/Note or explicit do-not + reason/trigger); (4) revisit prior Retro items and archive research once all consumers close.
