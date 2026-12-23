---
status: 已修
severity: P2
opened: 2026-12-22
source: contract
---

# BUG-241：首页 priorityAlerts 与 hero 卡片选出的「最紧急报价」相反（null 毛利报价）

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L8 同事实两出口：demo 追加 含税报价=0 的 BJ-2026-9999；home.ts 的 quote-breach 把它排第一，而 buildHeroDecisionCards 把它排最后

## 症状

demo 追加 含税报价=0 的 BJ-2026-9999 后：home.ts 的 quote-breach priorityAlert 把 trueMarginBps 为 null 的「不能接」排第一（?? -Infinity），priorityAlerts[0].targetQuoteId=BJ-2026-9999；buildHeroDecisionCards 把 null 当 999999 排最后，hero[0].anchorId=BJ-2026-1201（8.86%）。同一 snapshot 两个「最紧急报价」出口相反；且 priorityAlert 的 ruleLabel 写「真实毛利 < 12.00% 底线」，而 quote 自己说真实毛利率无法计算。

## 分诊与授权

- 严重级：P2 — 两个出口的紧急度排序相反，说法与真实结论不一致。
- 表面 / 边界：engine home / client cockpit-seams / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l8/zero-quote-hero.ts：

  priorityAlerts[0].targetQuoteId = BJ-2026-9999；eyebrow 报价跌破底线 · BJ-2026-9999
  buildHeroDecisionCards[0].anchorId = BJ-2026-1201（8.86%）

期望：两出口同选一单（或至少 quote-breach 不把 null 毛利说成「< 底线」）。

## 根因（假设 → 已证）

home.ts:127-136,166-173 与 cockpit-seams.ts:404-420 对 trueMarginBps=null 的排序键不同。

## 牵出的失败类

紧急度排序两出口不一致第 1 次｜处置：待用户决定修复。


## 修法

对齐 priorityAlerts 与 buildHeroDecisionCards 的报价排序（不能接优先 + null 毛利率排在可算值之后），且 null 毛利率时 ruleLabel 诚实说明无法计算。

## 修复判据

含 0 元 null 毛利率报价时 priorityAlerts[0].targetQuoteId 与 buildHeroDecisionCards[0].anchorId 一致。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-241

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/home.ts",
    "packages/dsh-deals-butler/src/client/cockpit-seams.ts",
    "tests/client/session-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node --input-type=module -e \"check BUG-241\"",
    "exit": 1,
    "output": "priorityAlerts[0].targetQuoteId=BJ-2026-9999 !== buildHeroDecisionCards[0].anchorId=BJ-2026-1201"
  },
  "green": {
    "command": "node --test tests/client/session-state-guards.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-state-guards.client.test.ts"
  }
}
```
