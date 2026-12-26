# 混合大单多角色并行锁约与毛利复核（wf-composite-parallel-audit）

> 一屏总览：针对 `06a-composite` 混合大单，先做拆包锁约核验，再按子包类型并行核查硬件贸易与实施运维风险，最后由宿主纯 BigInt 核验防交叉补贴洗白。

## 拓扑波次（由 `steps[].dependsOn[]` 自动推导）

```text
Wave 1: [scope-lock-audit] (scope-auditor)
             ├──▶ Wave 2a: [trade-subpkg-audit] (trade-subpkg-auditor)   [runWhen: hasSubPackage.trade-epc]
             └──▶ Wave 2b: [delivery-ops-audit] (delivery-ops-auditor)   [runWhen: hasDeliveryOrOpsSubPackage]
                                ▼
Wave 3: [host-economics-verdict] (host-economics-gate · reconcile-composite-locks-and-evaluate)
```

## 角色与 Gate 矩阵

| 步骤 (`stepId`) | 角色 (`roleId`) | 类型 | 入口 Gate | 出口 Gate 与失败动作 |
|---|---|---|---|---|
| `scope-lock-audit` | `scope-auditor` | `llm-subagent` | 必填 `dealId`、`composite.subPackages` → `clarify` | `output-schema` / `no-mental-math` → `retry(1)`；`evidence-verified` 锁约必有原文 → `retry(1) → downgrade-unverified` |
| `trade-subpkg-audit` | `trade-subpkg-auditor` | `llm-subagent` | 需 `报价/` 或 `原始资料/` → `degrade` | `output-schema` / `no-mental-math` → `retry(1)`；`evidence-verified` 返点必有原文 → `downgrade-unverified` |
| `delivery-ops-audit` | `delivery-ops-auditor` | `llm-subagent` | 必填 `composite.subPackages` → `block` | `output-schema` / `no-mental-math` → `retry(1)`；范围排除声明核验 → `downgrade-unverified` |
| `host-economics-verdict` | `host-economics-gate` | `host-deterministic` | 收到拆包锁约结果 → `block` | `accounting-conserved` + `verdict-matches-clauses` → `block` |

## 3 层定制入口
- **Layer 1（公司纯数据热生效）**：`<dataDir>/定制叠加/archetypes/06a-composite/workflows.override.json` 可启停或收紧策略检查，禁止放 `.md`/脚本，禁止弱化 `invariant` 锁。
- **Layer 2（管理员伴生 Bundle）**：通过 `ctx.dealsArchetypes` 挂载新角色与新流程。
