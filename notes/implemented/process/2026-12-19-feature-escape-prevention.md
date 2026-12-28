# Agent Note: Feature 防逃逸用逃逸面清单与独立反例走查

Status: implemented

## Problem

2026-12-18 的探索性测试在 `pnpm check` 114 项与三个探针全绿时发现 24 个缺陷（P1 4 / P2 20），没有一例由既有门禁抓住。跨卡看，它们不是 24 个互不相干的「第 1 次」，而是六类逃逸：合同条款没有可执行断言、状态/边界没有枚举、同一事实多个出口各算一遍、门禁只验形状、Feature 收口前没有独立反例走查、Retro 建议没有 owner。事后修 24 个 bug 并给每例补守卫，仍不能防止下一次同类；需要一条长期规则：feature 开工前把六格逃逸面写明，收口前由非实现者按同一张表试着证伪。

## Decision

- 新增 [escape-surface 方法](../../../_backlog/methods/escape-surface.md) 与 issue 模板的 `## 逃逸面清单`：合同、状态、边界、多出口、信任边界、漂移六格；每格要么有测试/命令证据，要么写人工/未验证 + 原因。本卡自身作为 pilot。
- 合同—测试账升为条款级：[CONTRACT-TEST-MAP.md](../../../docs/verification/CONTRACT-TEST-MAP.md) 每行是 anchor → 行为 → 断言/命令或未覆盖原因；`checks/rules/contract-map.ts` 还校验边界台账每行有证据；2026-12-29 A2-1 已拆除合同正文 SHA-256 指纹锁，anchor/证据/四合同覆盖仍校验。
- 新 issue 卡（opened ≥ 2026-12-19，不按 `类型` 自报豁免）收口前必须有 `## 逃逸面清单`（六格）与 `## 反例走查`（执行者/命令/结果/发现/未覆盖），`checks/rules/backlog.ts` 硬门；纯文档/形状卡写「不适用 — 理由」，旧卡豁免。走查由非实现者（另一个 agent 或用户指定的人）做，发现走 bug 通道。
- 非 demo 页面状态进入 `check:runtime`：`probe:page:states` 固定跑 `missing-opportunities` 与 `empty-dir` 两个真实 fixture；`probe:page` 仍只覆盖 demo。
- 同一事实一个 owner 的结构规则写在 [ARCHITECTURE](../../../docs/design/ARCHITECTURE.md#同一事实一个-owner)，首个跨出口等价断言在 [same-fact.contract.test.ts](../../../tests/engine/same-fact.contract.test.ts)（快照写/读与 health 对重复商机一致）。
- Retro 每条可执行建议必须有载体（issue/bug/Note 或不做 + 理由/触发），下次 Retro 回访；本次 6 项预防项已在 [research 题名页](../../../_backlog/_archived/research/bug-batch-retro/README.md) 回访表登记。

## Alternatives considered

**只加测试/追行覆盖率。** 24 例中 17 例是 contract 来源，合同写对却没有断言；覆盖率只说明代码被执行，不说明断言钉住合同。拒绝。

**只加 review checklist。** 没有载体和会红的门，就会像这次一样停在 research。拒绝。

**把六类都做成硬门禁。** 语义覆盖不能机器证明；门禁只查账的形状（anchor、证据、记录），语义由评审与独立走查负责，避免变成填表即通过。拒绝。

**为每个 bug 写 Agent Note / 每个类写 helper。** 机械修复由卡、测试、docs 承载；只为这条长期规则写一篇 Note。拒绝。

**一次全量上。** 先用一张新 Feature（本卡）做 pilot，再回填 24 例的六类。拒绝一次全量。

## Consequences

- 新 Feature 卡多两步：开工前填六格、收口前非实现者走查；不做/未验证要写原因。旧卡不追溯。
- 改合同不再要求更新文档指纹（2026-12-29 A2-1 起）；条款账的 anchor/证据/覆盖仍由 `verify` 校验，语义由评审与独立走查负责。
- 门禁只覆盖 `missing-opportunities` 与 `empty-dir` 两个页面状态；其他状态仍需 fixture/测试补。真实模型、人工视觉、真实数据仍未验证。
- 逃逸类统计/复发触发仍未做（本次没有把 bug 卡加结构化逃逸类字段）。
