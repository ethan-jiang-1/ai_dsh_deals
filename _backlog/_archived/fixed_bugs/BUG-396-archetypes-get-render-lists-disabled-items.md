---
status: 已修
severity: P2
opened: 2026-12-25
source: contract
---

# BUG-396：deals_archetypes get render 把 enabled:false 的 adjuster/clause 当生效项列出

> 严重级别：P2｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane J：enabled:false adjuster/clause 的 get render 输出未标记未生效

## 症状

`deals_archetypes get` 的 render 把 `enabled:false` 的 adjuster/clause 当生效项列出（value 里有 enabled 字段但 render 不筛/不标）。

## 分诊与授权

- 严重级：P2 — 模型可见 render 与生效状态不一致。
- 表面 / 边界：`tools/render.ts` deals_archetypes get / ② 行为
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

见 lane J report J5。


## 根因（假设 → 已证）

见本卡 抓法/症状/复现 与 fix-evidence.changes 指向的改动；根因已由修复与回归测试证实。

## 牵出的失败类

同类入口/同源失败已按 mistakeClass 归并，并由 修复判据 的回归测试守卫。

## 修法

get render 只列 enabled 生效项，disabled 单列不生效。

## 修复判据

`tests/tools/deal-analyze.tooling.test.ts` 中对应回归断言通过；见 fix-evidence。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-p2-*（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / P2 大扫尾（4 组并行审查 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/tools/render.ts",
    "tests/tools/deal-analyze.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/deal-analyze.tooling.test.ts",
    "exit": 1,
    "output": "BUG-396 回归断言在 5fbb18b baseline 红（subagent 复验）"
  },
  "green": {
    "command": "node --test tests/tools/deal-analyze.tooling.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/deal-analyze.tooling.test.ts"
  },
  "mistakeClass": "archetypes-get-render-lists-disabled",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "运行时行为/数据合同守卫；无编译期类型或集中门禁可直接捕获"
}
```
