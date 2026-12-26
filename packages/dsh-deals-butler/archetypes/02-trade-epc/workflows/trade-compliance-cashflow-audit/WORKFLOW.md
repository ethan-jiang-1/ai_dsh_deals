# 贸易资质返点采证与账期风险复核（wf-trade-compliance-cashflow-audit）

> 一屏总览：针对 `02-trade-epc` 背靠背贸易单，**100% 局部自完备流水线**（本目录自带 `roles/*.md`，与其他生意流水线零耦合）。串行执行贸易采证 → 账期复核 → 宿主纯 BigInt 核验，演示 Layer 1 策略级零代码收紧（如缺原厂授权书直接升级老板）。

## 拓扑波次（由 `steps[].dependsOn[]` 自动推导）

```text
Wave 1: [evidence-collect] (trade-evidence-collector · roles/trade-evidence-collector.md)
             ▼
Wave 2: [cashflow-risk-review] (cashflow-risk-reviewer · roles/cashflow-risk-reviewer.md)
             ▼
Wave 3: [host-economics-verdict] (host-economics-gate · evaluate-deal-with-audit)
```

## 角色与 Gate 矩阵

| 步骤 (`stepId`) | 角色 (`roleId`) | 类型 | 入口 Gate | 出口 Gate 与失败动作 |
|---|---|---|---|---|
| `evidence-collect` | `trade-evidence-collector` | `llm-subagent` | 必填报价/采购额 → `clarify`；来源目录 → `degrade` | `output-schema` / `no-mental-math` → `retry(1)`；返点原文核验 → `downgrade-unverified`；授权书（`policy`）→ `downgrade-unverified` |
| `cashflow-risk-review` | `cashflow-risk-reviewer` | `llm-subagent` | 必填上下游账期 → `clarify` | `output-schema` / `no-mental-math` → `retry(1)`；背靠背原文核验（`policy`）→ `downgrade-unverified` |
| `host-economics-verdict` | `host-economics-gate` | `host-deterministic` | 贸易载荷齐全 → `block` | `accounting-conserved` + `verdict-matches-clauses` → `block` |

## Layer 1 公司定制示例（零改代码）
在 `<dataDir>/定制叠加/archetypes/02-trade-epc/workflows.override.json` 中设置：
- `stepOverrides.evidence-collect.checkOverrides.epc-ev-exit-dealer-auth.onFail = "escalate-boss"`；
- 或追加 `extraExitChecks` 闭集 `predicate`（如账期差 > 200 天必报老板）。
