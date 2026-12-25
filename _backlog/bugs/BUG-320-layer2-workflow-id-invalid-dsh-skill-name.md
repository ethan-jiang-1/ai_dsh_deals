---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-320：Layer 2 workflow id 允许大写/点/下划线，成为 DSH 非法 skill 名并让整个 deals-archetypes skill 目录 reject

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane D：注册 id=WF_Trade_Check.v2 的 Layer 2 工作流 → createArchetypeSkillProvider.list() 原样返回非法候选名；对照本机 DSH dsh-skill 的 SKILL_NAME 正则与 validateCandidate 抛点

## 症状

Layer 2 注册的工作流 id 允许大写/点/下划线（`SAFE_BUNDLE_ID_RE = /^[a-zA-Z0-9][a-zA-Z0-9._-]{0,63}$/`，v2 的 `SAFE_ID_RE` 同样），`createArchetypeSkillProvider.list()` 原样把它作为候选 `name` 返回；而 DSH `0.3.0-rc.4` 的 `dsh-skill` 要求 `SKILL_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/`，且 `validateCandidate()` 在**每个 provider 的 try/catch 之外**抛出。只要有一个合法注册的 Layer 2 workflow id 是 `WF_Trade_Check.v2`，该层整个 skills catalog `collect` 就会 reject（所有 skill 都拿不到，而非只丢这一条）。

## 分诊与授权

- 严重级：P1 — 一个通过 registry 合法校验的 Layer 2 workflow id 即可打断 deals preset 的整个 skill 目录（`provider: 'deals-archetypes'`；ARCHITECTURE.md:169），影响所有动态 skill 与模型可见面。
- 表面 / 边界：`engine/archetype-registry.ts` × `tools/archetype-skill-provider.ts` × DSH `dsh-skill` / ③ 注册（skill provider）
- DSH 不变量：fail-loud；不得把非法 skill 名放进目录
- 触及面：none（本轮只报不修）
- 授权：本轮只报不修（用户 2026-12-25 直派）；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-d/D05-skill-name.ts`
边界：`archetype-registry.ts:112`（SAFE_BUNDLE_ID_RE）、`:763-765`（id 校验）、`:780`（workflow id 同一 regex）；`archetype-skill-provider.ts:278-290`（候选 `name: wf.id` 未再校验）；`workflow-gate-core.ts:125`（v2 SAFE_ID_RE 同样允许）；本机 DSH `dsh-skill/src/index.ts:25/638/732-737` — 实际输出：

```text
registry accepted workflow id? [ 'WF_Trade_Check.v2' ]
candidates returned: 11 | DSH-invalid names: ["WF_Trade_Check.v2"]
first invalid name accepted by registry (SAFE_BUNDLE_ID_RE)? true
```

期望：provider 只返回 DSH `SKILL_NAME` 合法的候选（过滤/跳过非法 id 并告警），或 registry 注册期拒绝该 id；实际返回 11 个候选，含非法名。

## 根因（假设 → 已证）

registry 的 id 白名单字符集比 DSH SKILL_NAME 宽；skill provider 的候选直接把 `wf.id` 当 `name` 发出去，没有用 DSH 的 kebab 正则过滤。DSH 在 provider 级 try/catch 之外对每个候选 `validateCandidate`（`dsh-skill/src/index.ts:638`），非法名 throw `SKILL_INVALID_DEFINITION`（`:732-737`），导致整层 catalog 失败（未在真实 DSH 会话安装实跑，源码级确认）。

## 牵出的失败类

ID 白名单与该 id 的下游消费者规范不一致（ID contract mismatch）｜处置：本轮仅建卡。
