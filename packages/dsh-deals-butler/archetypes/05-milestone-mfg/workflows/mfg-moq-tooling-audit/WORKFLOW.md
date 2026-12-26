# 定制生产 MOQ 保底、模具分摊与良率联审（wf-mfg-moq-tooling-audit）

> 一屏总览：针对 `05-milestone-mfg` 定制生产/OEM 里程碑单，**100% 局部自完备流水线**。第一轮并行审校 MOQ 保底/NRE 开模锁约与良率/BOM 备料账期，第二轮由宿主纯 BigInt 核验锁定全单毛利与保本起订量。

## 拓扑波次（由 `steps[].dependsOn[]` 自动推导）

```text
Wave 1 (并行): [moq-tooling-audit] (mfg-moq-tooling-auditor)  ∥  [yield-credit-review] (mfg-supply-credit-reviewer)
                                           ▼
Wave 2 (汇合):              [host-economics-verdict] (host-economics-gate · 纯 BigInt)
```

## 关卡与门禁

| 步骤 | 角色 | 执行者 | 入口 Gate | 出口 Gate |
|---|---|---|---|---|
| `moq-tooling-audit` | `mfg-moq-tooling-auditor` | `llm-subagent` | 起订量/单价/NRE 必填 → `clarify`；资料目录 → `degrade` | `output-schema` / `no-mental-math` → `retry`；MOQ 保底原文 → `downgrade-unverified`；NRE 补差条款（policy）→ `downgrade-unverified` |
| `yield-credit-review` | `mfg-supply-credit-reviewer` | `llm-subagent` | BOM 成本/报废率必填 → `clarify` | `output-schema` / `no-mental-math` → `retry`；良率标准原文（policy）→ `downgrade-unverified` |
| `host-economics-verdict` | `host-economics-gate` | `host-deterministic` | 载荷必填 → `block` | `accounting-conserved` + `verdict-matches-clauses` → `block` |
