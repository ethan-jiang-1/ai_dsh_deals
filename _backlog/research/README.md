# research/ · 研究题与活跃材料

研究按**题**组织：一个目录 + 一张题名页 `README.md`。题名页回答「研究什么、服务谁、长出哪些卡、有哪些材料」。结论未定先在 [research](../README.md) 立题；吃透且「现在做」→ promote 成 [issue](../issues/README.md)，用 `消费者`/`产出的卡` 链回去。最后一个活跃消费者离开后整目录迁入 [`../_archived/research/`](../_archived/research/README.md)。

## 一个研究题

```
<slug>/README.md            ← 题名页
<slug>/YYYY-MM-DD-<slug>.md ← 研究正文
```

```markdown
---
status: 调研中
opened: YYYY-MM-DD
---

# <名头>：<一句话>

> 状态：调研中
> 问题：这轮研究要回答什么
> 消费者：<发起/使用它的卡、bug、Note 或授权工作；写链接>
> 产出的卡：<结论落地后新立的卡；没有写 —>
> 结论：—（已定性时写一句话或链接）
> 归档：YYYY-MM-DD（归档后补）

## 材料
| 文件 | 作用 | 日期 |
|---|---|---|
```

## 约定

- **slug** 小写 kebab-case，不带日期；归档不改名。**正文** `YYYY-MM-DD-<slug>.md`，frontmatter 首字段 `topic`、第二 `intent`，不写 `status`。
- **材料**在题名页逐份点名 `.md`；资产（图片、原型）按文件或目录点名。
- **界面版本底站（HTML Baseline）：** 界面结构/信息架构/视觉体系的版本级调整须新建独立研究题，产出单文件离线可交互 HTML（`prototype/*.html`，零外链、严格 CSP、直连零依赖引擎/演示快照）及 headless Chrome E2E 断言与参考截图；落地收口后随研究题归档冻结。
- **消费者与产出的卡**写相对链接，没有写 `—`；研究结论落地后卡正文链回题名页。
- **归档：** 最后一个活跃消费者离开后（含支撑 issue 已归档）同一次变更 `git mv` 整个目录到 `_archived/research/<slug>/`；题名页补 `> 归档：YYYY-MM-DD`，`status` 保持 `已定性`，更新活跃与归档索引。共享题有活跃消费者就留着。

## 索引

| 研究题 | 一句话 |
|---|---|
| [connector-data-intake-and-hybrid-ledger](connector-data-intake-and-hybrid-ledger/README.md) | 混合账本连接器与双视角配置舱（界面分家 + 隔离版 AI 代配 + 真 guard-policy）；Layer A / Phase B1 / B1.5 已结 |
| [what-and-eval-root-mechanics-reset](what-and-eval-root-mechanics-reset/README.md) | Post-Round-4 深度剥洋葱（4 大倒置、12 现存缺陷、15 存活变异、20 评测 FP/FN 与 5× 提速架构）；已 promote 5 张待落地卡 |

当前有 2 项活跃研究题；归档题名见 [_archived/research/README.md](../_archived/research/README.md)。

## 收什么 / 不收什么

- **收**：服务活跃卡、值得保留的调研材料；半成品合法。
- **不收**：抛弃型草稿；价值越过所有卡的长期参考（归 `docs/` 或 Agent Note）。
