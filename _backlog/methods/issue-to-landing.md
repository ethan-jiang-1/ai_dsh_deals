---
name: issue-to-landing
description: Land an approved issue in this repository: implement at the right surface, collect per-criterion evidence, record review and unverified boundaries, and close the card and its carrier in the same change.
whenToUse: An issue card is in 待落地 and has explicit authorization to implement, or the work is an in-scope repair under the operation-permission matrix. Not for a card still in 推敲中 and not for an unapproved content iteration.
---

# Land an approved issue

**Input:** an issue card in `待落地` with non-empty `## 验收标准`, `## 方案与取舍`, `## 关闭条件`, `## 落地记录`, and a `去向：` line; explicit authorization for the work (see the [operation-permission matrix](../../AGENTS.md#操作权限矩阵)).
**Output:** the change in the tree, `## 落地记录` with per-criterion results, a valid `json issue-evidence` block and a `审查：` line, updated docs/notes, and the card archived as `已结` with its carrier; any supporting research whose last active consumer was this issue is archived in the same change.

`待落地` is readiness, not authorization. If the card has no authorization, or the work would change public behavior, a gate/acceptance contract, a recorded decision, or a preset declaration without the required authorization, stop and leave the card for the user.

## 1. Start the landing record

Before editing, replace the placeholder in `## 落地记录` with the start date, scope, and the surfaces you expect to touch (engine / tools / host / client / preset / skills / docs). Keep `status: 待落地` while work is in progress; the card is the progress record, not a separate progress file.

If the work reveals a product choice that is not in the card, return to the card or `_backlog/` before inventing it. Do not change the acceptance criteria to match what was implemented.

### 1.5 Write the red example before the implementation

For behavior changes, confirm the pre-agreed public seam (1-line trade-off each) first, then add the failing test, probe, or Given/When/Then BDD scenario and observe it fail; record the red command and failure signal in the landing record. Follow the **Two-Edit Ruler** (assert observable contract, not internal code structure so legal refactors stay green) and keep rationale concrete (name the exact principle/constraint and which decision it changed). Agent-facing contracts (tool output, render text, skill/persona clauses, route payloads, page states) must assert what the model or page actually sees; pure model behavior is observed in a real preset session and never claimed from a unit test. See [CHARTER](../../CHARTER.md) and the [deals-tdd-bdd skill](../../.agents/skills/deals-tdd-bdd/SKILL.md).

## 2. Implement at the right surface

Follow the owning directory's `AGENTS.md` and the repository order:

1. numbers/rules: `packages/dsh-deals-butler/src/engine/` and `tests/engine/` first;
2. then `src/tools/`, `src/host/`, `src/client/`;
3. then `presets/deals.patch.yml` and `presets/deals/skills/` (preset declarations need explicit authorization);
4. update the owning docs, skills, fixtures, and any Agent Note/GLOSSARY in the same change.

Load `dsh-doc` before touching DSH APIs, preset rows, tools, or the client. Do not patch the global DSH installation or an existing/global profile.

## 3. Collect evidence, not claims

For each acceptance criterion, name the real evidence owner (see [validation-evidence](validation-design.md)) and run it. Do not use one end-to-end demo as proof for engine, model, and page behavior.

| Surface | Evidence route |
|---|---|
| Engine / tools / host / client logic | focused `node --test` files, then `pnpm test` |
| Repository shape, links, backlog, notes | `pnpm verify` / `pnpm backlog:verify` / `pnpm notes:verify` |
| Bundle / preset / skills / tool visibility | `pnpm probe:harness` (isolated temp `DSH_HOME`) |
| Client page opens and renders | `pnpm probe:page`; then the [browser checklist](../../docs/verification/VERIFICATION.md#首页浏览器检查单) when a real browser is available |
| Model behavior / skill wording | a real session in the 生意管家 preset; record what was observed and what was not |
| Human product judgment | leave `human-pending` and record the question; only the user can answer it |

`pnpm check` (test + verify + gate-negative) must be green. If a surface was not run, say so in the record; do not write "verified" for a skipped check.

## 4. Write the landing record

In `## 落地记录` write:

- **变更：** the files/surfaces changed.
- **逐条验收：** one row per criterion with `pass` / `fail` / `blocked` / `human-pending` and its evidence pointer.
- **验证命令：** commands actually run and their exit status.
- **审查：** run Fresh-Context `Spec ∥ Standards` Two-Axis Review (using `CODING_STANDARDS.md`, keeping both axes separate and cited) and record `审查：通过 — <reviewer/date/scope>` or `审查：跳过 — <reason>`. A skipped review is not `verified`.
- **未验证边界：** what the evidence does not prove.

Then add the machine-readable block. The verifier checks its shape, not whether the claims are true:

````json issue-evidence
{
  "changes": ["packages/dsh-deals-butler/src/client/index.ts", "tests/client/view-render.client.test.ts"],
  "criteria": [
    { "criterion": "<the acceptance criterion>", "result": "pass", "evidence": "<command or artifact>" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 }
  ],
  "unverified": ["<what was not observed>"]
}
````

`result` is one of `pass`, `fail`, `blocked`, `human-pending`. A card with a `fail` or `blocked` criterion must not close; record the gap and create or link a follow-up. `gates` records the commands actually run (exit is the oracle, not a summary sentence). `unverified` is required and may be an empty array only when nothing is left unobserved.

## 5. Close

Only when every criterion is `pass` (or a human has explicitly accepted a `human-pending` result):

0. **经验内化（归档前必问）：** review pitfalls and reusable patterns discovered during implementation and Two-Axis Review; route each generalizable lesson to the highest fitting durable lever (L1 shared primitive → L2 static/AST gate → Review-only `CODING_STANDARDS.md` → owning subtree `AGENTS.md` → living Agent Note), never leaving it only in chat or an archived card.
1. set `可关闭：是` and `status: 已结` in the card;
2. `git mv` the card to `_backlog/_archived/settled_issues/`;
3. update the active issue index and the archive index;
4. if the `待落地` count changed, update the current phase in [docs/product/ROADMAP.md](../../docs/product/ROADMAP.md#当前阶段);
5. if the UI changed, append the implementation record to the [UI/UX design ledger](../_archived/research/ux-ui-v1-prototype/2026-12-17-ux-ui-design-evolution.md);
6. if the change produced a durable decision, write/update the Agent Note (see [issue-to-note](issue-to-note.md)); if it produced delivery evidence, update [docs/verification/VERIFICATION.md](../../docs/verification/VERIFICATION.md) honestly;
7. close the carrier in the same change when the `去向` is `implemented`;
8. **archive the supporting research in the same change.** For every active research title page whose `消费者` links this issue: if this issue was its last live consumer (check the other consumer links, including shared topics), `git mv` the whole topic directory to `_backlog/_archived/research/<slug>/`, add `> 归档：YYYY-MM-DD` (status stays `已定性`), and update both research indexes. If another live consumer remains, keep the topic active and record the remaining consumer. Do not leave a research topic alone after the issue it supported is archived.

A `已结` card with a non-empty `## 落地记录` is checked for a valid `json issue-evidence` block and a `审查：` line. Older cards without `## 落地记录` are grandfathered; do not rewrite them.

**Done:** a future reader can start from the card, see what changed, which criterion passed on what evidence, what review happened, what was not verified, and where the decision now lives — with the card, its carrier, and the no-longer-consumed research archived in the same change.
