# issues/ · 还没结束的问题

一文件一张卡。先找已有问题；缺陷记在 [bugs](../bugs/README.md)。流程与关闭条件见 [backlog 入口](../README.md)；本区协议 = [门牌](../AGENTS.md)。

## 活跃清单

当前阶段以 [ROADMAP 当前阶段](../../docs/product/ROADMAP.md#当前阶段) 为唯一正本；每张卡状态看 frontmatter。索引表的类型、状态与结论倾向由 `pnpm backlog:verify` 对照卡片检查。

| 卡 | 类型 | 状态 | 结论倾向 |
|---|---|---|---|
| [连接器 Layer B（Phase B2）：按户授权的真实企业连接试点与隔离 AI 代配实测](2026-12-21-connector-layer-b-live-wiring.md) | Feature | 等人拍板 | 未定 |
| [Wave 0：快闭环、零 Flake 与反 Goodhart 门禁底座](2026-12-29-01-fast-honest-loop-and-anti-goodhart-gates.md) | Task | 待落地 | 现在做 |
| [Wave 1A：引擎 / Policy / Workflow 现存缺陷修复与单源真相统一](2026-12-29-02-fix-live-engine-policy-workflow-bugs-and-truth-unification.md) | Feature | 待落地 | 现在做 |
| [Wave 1B：客户端 / Host 现存缺陷修复、单源证据 Hook 与规范线型契约](2026-12-29-03-fix-live-client-host-bugs-single-evidence-and-wire-contract.md) | Feature | 待落地 | 现在做 |
| [Wave 1C：运行态 AI 工具 Schema / 渲染修复、评测 20 缺陷清零与真模型破冰](2026-12-29-04-fix-runtime-ai-tools-render-and-real-model-eval.md) | Feature | 待落地 | 现在做 |
| [Wave 2：全核心 15 处存活变异补牙、`test:teeth` 入 CI 与经验永久内化](2026-12-29-05-product-test-teeth-expansion-and-durable-internalization.md) | Task | 待落地 | 现在做 |

当前活跃 issue `6` 张（`待落地` 卡 `5` 张）。历史已结卡见 [_archived/settled_issues](../_archived/settled_issues/README.md)。Layer B（真实企业 OAuth、改 preset、共享 profile、远端 `schedule`）保持按户独立授权门。

## 写一张卡

文件名 `YYYY-MM-DD-<slug>.md`。开头让下一位读者知道：解决什么、当前情况、还缺什么、下一步；事实、假设、建议分开写。`Feature` = 可观察行为会变；`Task` = 交代码/文档/配置/结论；分不清写 `未定`。

```markdown
---
status: 推敲中
opened: YYYY-MM-DD
---

# <标题>

> 立卡：YYYY-MM-DD ｜ 状态：推敲中 ｜ 类型：未定 ｜ 结论倾向：未定 ｜ 可关闭：否

**问题与期望结果：** … **当前情况：** … **未决问题：** … **下一步：** …

## 已知与未决
## 方案与取舍
## 逃逸面清单
（Feature / 行为改动按 [escape-surface](../methods/escape-surface.md) 填六格；纯文档写「不适用 — 理由」。）
## 真实面
（opened ≥ 2026-12-25 必填：真实 DSH/工具/页面由哪条 probe 覆盖；未验证写原因。）
## 验收标准
## 落地记录
## 反例走查
## 关闭条件
```

- **结论倾向**闭集 `未定 | 现在做 | 以后做 | 不做 | 并入已有`，是推敲期出口命名，不是状态。`现在做` 且票齐 → `待落地`（准备进开发，不是授权）。
- **逃逸面硬门**（`opened ≥ 2026-12-19` 的已结 issue）：必须有 `## 逃逸面清单`（六格）与 `## 反例走查`（执行者/命令/结果/发现/未覆盖）；纯文档写「不适用 — 理由」，不按类型自报豁免；旧卡豁免。
- **真实面字段**（`opened ≥ 2026-12-25`，任何状态）：必须有非空 `## 真实面`——真实 DSH 挂载/工具可见/配置 schema 与页面由哪条 probe 覆盖，或「未验证 — 原因」。只查形状，不证明跑过。
- **落地记录与 `json issue-evidence`**：有 `## 落地记录` 的卡收口时放：
````json issue-evidence
{
  "changes": ["<仓内路径>"],
  "criteria": [{ "criterion": "<验收标准>", "result": "pass", "evidence": "<命令/产物>" }],
  "gates": [{ "command": "pnpm check", "exit": 0 }],
  "unverified": ["<没观察到的边界>"]
}
````
`result` ∈ `pass|fail|blocked|human-pending`；fail/blocked 不能关。`已结` 卡另需 `审查：通过 — …` 或 `审查：跳过 — 理由`。行为改动先写红样例/BDD 与失败信号，再写绿证据（纯文档写豁免理由）。旧卡无 `## 落地记录` 不回填。方法见 [issue 落地](../methods/issue-to-landing.md)。

## frontmatter 与状态

`status` 是当前阶段唯一家；卡片 `状态：` 行是镜像。`status` 顺序固定 `status`、`opened`。活跃：`推敲中` / `待落地` / `等人拍板`；归档：`已结` / `叫停`。状态带 🔒 的卡只有用户能判触发，agent 只报告与建议。
