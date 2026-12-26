# 订阅多年锁约与上线回本联审（wf-saas-retention-sla-audit）

> 一屏总览：针对 `03-recurring-saas` 订阅/托管运维单，**100% 局部自完备流水线**。第一轮并行审校多年不可撤销锁定期与上线实施/SLA 边界，第二轮由宿主纯 BigInt 核验核算真实回本周期与锁定期贡献。

## 拓扑波次（由 `steps[].dependsOn[]` 自动推导）

```text
Wave 1 (并行): [term-lock-audit] (saas-term-lock-auditor)  ∥  [sla-onboarding-review] (saas-sla-boundary-reviewer)
                                           ▼
Wave 2 (汇合):              [host-economics-verdict] (host-economics-gate · 纯 BigInt)
```

## 关卡与门禁

| 步骤 | 角色 | 执行者 | 入口 Gate | 出口 Gate |
|---|---|---|---|---|
| `term-lock-audit` | `saas-term-lock-auditor` | `llm-subagent` | 席位/年费/年限必填 → `clarify`；资料目录 → `degrade` | `output-schema` / `no-mental-math` → `retry`；多年锁约原文 → `downgrade-unverified`；解约违约金（policy）→ `downgrade-unverified` |
| `sla-onboarding-review` | `saas-sla-boundary-reviewer` | `llm-subagent` | 实施成本/计费周期必填 → `clarify` | `output-schema` / `no-mental-math` → `retry`；按年预付原文（policy）→ `downgrade-unverified` |
| `host-economics-verdict` | `host-economics-gate` | `host-deterministic` | 载荷必填 → `block` | `accounting-conserved` + `verdict-matches-clauses` → `block` |
