---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-374：companion kernel 的 confidence 只看 evidence 数组长度、不看 verified：未核验证据被标已证实

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane M：同一 unverified evidence 输入 companion.get confidence=已证实 而内置 deriveConfidence=推断

## 症状

companion kernel 的 `confidence` 把「evidence 数组任意长度」当已证实，不看 `verified`：`src/index.ts:239` `(input.evidence?.length ?? 0) > 0 ? '已证实' : '推断'`。未通过原文核验的 evidence 也被标「已证实」。复现：`unverified evidence: companion confidence=已证实 builtin confidence=推断`。内置 `deriveConfidence`（deal-economics-core.ts:855）要求 `unknowns.length===0 && evidence.some(e=>e.verified)` 才「已证实」。

## 分诊与授权

- 严重级：P1 — 证据降级红线（硬约束 3：原文摘录校验通过才标「已发现」；未核验不能升格为已证实）；companion 自定义 kernel 绕过 verified 检查。
- 表面 / 边界：`companion/src/index.ts` 自定义 kernel confidence / ② 行为
- DSH 不变量：证据与降级（未核验不得「已证实」）
- 触及面：none
- 授权：本轮只报不修；卡片停在 `排查中`

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-m/repro-m3-confidence.ts`
边界：`companion/src/index.ts:239`；内置 `deal-economics-core.ts:855` — 实际输出：

```text
unverified evidence: companion confidence= 已证实  builtin confidence= 推断
```

## 根因（假设 → 已证）

companion 只检查 `evidence.length > 0`，未检查 `evidence[i].verified`；未考虑 unknowns 的 impactsEconomics。

## 牵出的失败类

自定义 kernel 绕过 evidence.verified 降级规则（confidence ignores verified）｜处置：本轮仅建卡。
