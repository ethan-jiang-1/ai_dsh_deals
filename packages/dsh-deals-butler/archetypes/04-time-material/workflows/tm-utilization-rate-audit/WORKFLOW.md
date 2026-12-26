# 按人月费率结算与闲置垫薪联审（wf-tm-utilization-rate-audit）

> 一屏总览：针对 `04-time-material` 按人月/驻场外包单，**100% 局部自完备流水线**。第一轮并行审校人月单价/封顶条款与闲置垫薪周期，第二轮由宿主纯 BigInt 核验锁定综合毛利与必谈条款。

## 拓扑波次（由 `steps[].dependsOn[]` 自动推导）

```text
Wave 1 (并行): [rate-settlement-audit] (tm-rate-settlement-auditor)  ∥  [bench-payroll-review] (tm-bench-risk-reviewer)
                                           ▼
Wave 2 (汇合):              [host-economics-verdict] (host-economics-gate · 纯 BigInt)
```

## 关卡与门禁

| 步骤 | 角色 | 执行者 | 入口 Gate | 出口 Gate |
|---|---|---|---|---|
| `rate-settlement-audit` | `tm-rate-settlement-auditor` | `llm-subagent` | 角色清单必填 → `clarify`；资料目录 → `degrade` | `output-schema` / `no-mental-math` → `retry`；按实结算原文 → `downgrade-unverified`；无免费封顶（policy）→ `downgrade-unverified` |
| `bench-payroll-review` | `tm-bench-risk-reviewer` | `llm-subagent` | 结算账期/闲置率必填 → `clarify` | `output-schema` / `no-mental-math` → `retry`；工时确认截止日原文（policy）→ `downgrade-unverified` |
| `host-economics-verdict` | `host-economics-gate` | `host-deterministic` | 角色载荷必填 → `block` | `accounting-conserved` + `verdict-matches-clauses` → `block` |
