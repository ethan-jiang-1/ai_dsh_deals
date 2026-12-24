# 医疗合规多角色审查（wf-companion-med-compliance-audit）

> Layer 2 伴生 Bundle 示例：演示零改宿主 TypeScript 新增单型无关的多角色合规审查流程（使用 `aggregate-audit-verdict` 算子）。

## 拓扑波次
```text
Wave 1: [dealer-auth-check] (dealer-auth-auditor)
             ▼
Wave 2: [compliance-verdict-aggregate] (host-economics-gate · aggregate-audit-verdict)
```

## 角色与 Gate 矩阵
| 步骤 (`stepId`) | 角色 (`roleId`) | 类型 | 入口 Gate | 出口 Gate |
|---|---|---|---|---|
| `dealer-auth-check` | `dealer-auth-auditor` | `llm-subagent` | `dealId` 必填 → `clarify` | `output-schema` / `no-mental-math` → `retry(1)`；`evidence-verified` → `downgrade-unverified`；`med-auth-exit-valid` → `escalate-boss` |
| `compliance-verdict-aggregate` | `host-economics-gate` | `host-deterministic` | 上游结果就绪 → `block` | `verdict-matches-clauses` → `block` |
