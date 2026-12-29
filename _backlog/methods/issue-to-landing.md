---
name: issue-to-landing
description: Land an approved issue in this repository: implement at the right surface, collect per-criterion evidence, record review and unverified boundaries, and close the card and its carrier in the same change.
whenToUse: An issue card is in 待落地 and has explicit authorization to implement, or the work is an in-scope repair under the operation-permission matrix. Not for a card still in 推敲中 and not for an unapproved content iteration.
---

# Land an approved issue

**Input:** a `待落地` card with non-empty `## 验收标准`, `## 方案与取舍`, `## 关闭条件`, `## 落地记录` and a `去向：` line, plus explicit authorization (see [operation-permission matrix](../../AGENTS.md#操作权限矩阵)).
**Output:** the change, `## 落地记录` with per-criterion results, a valid `json issue-evidence` block and `审查：` line, updated docs/notes, and the card archived as `已结` with its carrier; the supporting research whose last active consumer was this issue is archived in the same change.

`待落地` is readiness, not authorization. If the card has no authorization, or the work would change public behavior, a gate/acceptance contract, a recorded decision or a preset declaration without the required authorization, stop and leave the card for the user.

## 1. Start the landing record

Before editing, replace the `## 落地记录` placeholder with date, scope and expected surfaces. Keep `status: 待落地` while work is in progress; the card is the progress record.

If the work reveals a product choice not in the card, return to the card or `_backlog/` before inventing it. Do not change acceptance criteria to match what was implemented.

**Red example first:** for behavior changes, confirm the pre-agreed public seam (1-line trade-off each), add the failing test/probe/BDD scenario and observe it fail; record the red command and signal. Follow the Two-Edit Ruler (assert observable contract, not internal code structure) and keep rationale concrete. Agent-facing contracts (tool output, render text, skill/persona clauses, route payloads, page states) must assert what the model or page sees; pure model behavior is observed in a real preset session. See [CHARTER](../../CHARTER.md) and [deals-tdd-bdd skill](../../.agents/skills/deals-tdd-bdd/SKILL.md).

## 2. Implement at the right surface

Follow the owning directory's `AGENTS.md`: engine → tools → host → client → preset/skills → docs; preset declarations need explicit authorization. Independent `待落地` cards with disjoint file ownership may execute in parallel Waves (`Wave 0 foundation → parallel implementation → convergence`), integrated back to `master` before closing. Avoid splitting tiny fixes into ceremony-heavy micro-cards. Update owning docs, skills, fixtures and any Agent Note/GLOSSARY in the same change. Load `dsh-doc` before touching DSH APIs/preset/tools/client; never patch global DSH or a shared profile.

## 3. Collect evidence, not claims

For each criterion name the real evidence owner and run it (use inner-loop focused `node --test` / `checks/verify.ts --only=<rule>` while iterating, then outer-loop `pnpm check` / `pnpm check:full` before closing; always record `uptime`/`loadavg` alongside wall-clock times):

| Surface | Evidence route |
|---|---|
| Engine/tools/host/client logic | focused `node --test`, then `pnpm test` + `pnpm test:teeth` |
| Repo shape, links, backlog, notes | `pnpm verify` / `backlog:verify` / `notes:verify` |
| Bundle/preset/skills/tool visibility | `pnpm probe:harness` (isolated temp `DSH_HOME`) |
| Client page | `pnpm probe:page`; browser checklist when a real browser exists |
| Model behavior/skill wording | Tier 1 real preset session (`live-runner` via `process.env`); `--self-check` is synthetic unit-check only, never live evidence |
| Human product judgment | leave `human-pending`, record the question |

`pnpm check` (typecheck + test + verify + gate-negative + test-teeth) must be green. Not run → say so; never call a skipped check verified.

## 4. Write the landing record

In `## 落地记录` write: **变更** (files/surfaces), **逐条验收** (pass/fail/blocked/human-pending + evidence pointer), **验证命令** (actually run + exit), **审查** (Fresh-Context `Spec ∥ Standards` Two-Axis Review using `CODING_STANDARDS.md`, both axes separate; `审查：通过 — <reviewer/date/scope>`; code-changing cards opened `>= 2026-12-29` may never use `审查：跳过`), **未验证边界**. Then add a machine-readable block; the verifier checks shape, not truth:

```json issue-evidence
{
  "changes": ["..."],
  "criteria": [{ "criterion": "<acceptance criterion>", "result": "pass", "evidence": "<command or artifact>" }],
  "gates": [{ "command": "pnpm check", "exit": 0 }],
  "unverified": ["<what was not observed>"]
}
```

`result` ∈ pass/fail/blocked/human-pending. A card with fail/blocked must not close; record the gap and a follow-up. `gates` records commands actually run (exit is oracle). `unverified` is required.

## 5. Close

Only when every criterion is pass (or a human accepted `human-pending`):

1. set `可关闭：是` and `status: 已结` in the card;
2. `git mv` it to `_backlog/_archived/settled_issues/`; update active + archive indexes (ROADMAP pending count is informational);
3. if UI changed, append to the [UI/UX design ledger](../_archived/research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md);
4. durable decision → write/update Agent Note ([issue-to-note](issue-to-note.md)); delivery evidence → update [VERIFICATION](../../docs/verification/VERIFICATION.md) honestly;
5. close the carrier in the same change when `去向` is `implemented`;
6. **archive supporting research in the same change.** For every active research title page whose `消费者` links this issue: if this issue was its last live consumer (check other consumer links, including shared topics), `git mv` the directory to `_backlog/_archived/research/<slug>/`, add `> 归档：YYYY-MM-DD` (status stays `已定性`), and update both research indexes. If another live consumer remains, keep it and record the remaining consumer.

Retro is not a per-card requirement: do it only when a human explicitly asks. See [Batch Retro in bug-to-fix](bug-to-fix.md#7-batch-retro-absorbed-from-retro) for the batch-triggered variant.

A `已结` card with a non-empty `## 落地记录` is checked for a valid `json issue-evidence` block and a `审查：` line; older cards are grandfathered.

**Done:** a future reader can start from the card, see what changed and which criterion passed on what evidence, what review happened, what was not verified, and where the decision now lives — with card, carrier and no-longer-consumed research archived in the same change.
