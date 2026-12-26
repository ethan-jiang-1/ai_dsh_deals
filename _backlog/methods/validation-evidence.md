---
name: validation-evidence
description: Route an approved acceptance criterion to this repository's real evidence owner, and name limits when no owner exists.
whenToUse: A plan states what must be true and needs credible evidence before or during implementation.
---

# Route acceptance evidence

**Input:** acceptance criteria with behavior class, input/state, pass/fail signal, and named human judges.
**Output:** one evidence route per criterion, with what it proves and what it does not.

## Local evidence owners

| Behavior | Evidence route | Proves | Does not prove |
|---|---|---|---|
| Engine arithmetic, parsing, risk rules, evidence checks | Focused `node --test` file(s), then `pnpm test` | The exercised deterministic behavior and contract | DSH mounting, model behavior, browser rendering |
| Repository shape, manifests, links, backlog structure | `pnpm verify` / `pnpm backlog:verify` | The registered mechanical checks and their test fixtures | Whether the checks are semantically sufficient |
| Bundle/preset/tool visibility | `plugin_manager` install result + a real new session with the 生意管家 preset; use `cordis_inspect` when available | Installed package, preset activation, tool visibility in that scope | Rendered client behavior, model judgment quality |
| Client panel UI | Live slot registration / client module loaded; with browser control, the authenticated page; without it, only syntax + manifest + slot inspection | Registration and, when available, rendered geometry | Business judgments, remote data content |
| Model behavior (cited conclusions, no invented math, refusing unsupported claims) | A real DSH session in the 生意管家 preset with the relevant data; inspect the actual response/tool calls | What reached the model/output in that scenario | General model reliability from one run |
| Backlog card quality | Human review / the card's own evidence links | The quality judgment itself | Implementation acceptance |

Use the current repo's package manager (`pnpm`) and scripts. Tests live next to engine code or in an owning test directory. Do not create a new evidence bucket when an existing owner fits.

## When no owner exists

Do not turn a missing test into a screenshot with a confident caption. First name a reading protocol: the assertion object, input/state, the command or file a later reviewer can inspect, and the limitation. If no durable owner exists, say so and ask whether to add one.

For this repo's browser GUI, real headless Chrome probes exist and are wired into `pnpm check:runtime` (`probe:page`, `probe:page:states`, `probe:v2`, `probe:ledger-refresh`, plus `e2e:run`). Those probes verify page loading, DOM state, API status, and zero console/runtime errors — they do NOT prove visual aesthetics, layout polish, or human usability. Never claim human visual acceptance from a headless probe alone; report visual/usability inspection as unverified when no human inspected the live page.

## Machine checks vs. semantics

`pnpm verify` and `pnpm backlog:verify` check shapes. They are not proof of card reasoning, evidence quality, user authorization, or product acceptance. Do not write `verified` when you only read the file.

**Done:** every criterion has a named route or an explicit statement that none exists, with a reading protocol and a plan to add one.
