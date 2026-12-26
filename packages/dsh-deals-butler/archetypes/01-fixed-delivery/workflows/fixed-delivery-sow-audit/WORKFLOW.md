# 定制交付范围锁约与回款垫资联审（wf-fixed-delivery-sow-audit）

> 一屏总览：针对 `01-fixed-delivery` 定制交付/工程项目，**100% 局部自完备流水线**。第一轮并行执行范围边界审校与付款质保复核，第二轮由宿主纯 BigInt 核验锁定真实毛利与必谈条款。

## 拓扑波次（由 `steps[].dependsOn[]` 自动推导）

```text
Wave 1 (并行): [sow-scope-audit] (sow-scope-auditor)  ∥  [delivery-payment-review] (delivery-payment-reviewer)
                                           ▼
Wave 2 (汇合):              [host-economics-verdict] (host-economics-gate · 纯 BigInt)
```

## 关卡与门禁

| 步骤 | 角色 | 执行者 | 入口 Gate | 出口 Gate |
|---|---|---|---|---|
| `sow-scope-audit` | `sow-scope-auditor` | `llm-subagent` | 报价/成本字段必填 → `clarify`；资料目录 → `degrade` | `output-schema` / `no-mental-math` → `retry`；范围锁约原文 → `downgrade-unverified`；免费二开排除（policy）→ `downgrade-unverified` |
| `delivery-payment-review` | `delivery-payment-reviewer` | `llm-subagent` | 首付/质保字段必填 → `clarify` | `output-schema` / `no-mental-math` → `retry`；付款节点原文（policy）→ `downgrade-unverified` |
| `host-economics-verdict` | `host-economics-gate` | `host-deterministic` | 载荷必填 → `block` | `accounting-conserved` + `verdict-matches-clauses` → `block` |
