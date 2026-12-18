# research/ · 研究题与活跃材料

研究按**研究题**组织：一个研究题 = 一个目录 + 一张题名页（`README.md`）。题名页是这轮研究的**名头**，回答「研究什么、服务谁、长出了哪些卡、有哪些材料」。研究收结、委托它的消费者离开后，整个目录原样迁入 [`../_archived/research/`](../_archived/research/README.md)。

总流程见 [backlog 入口](../README.md)；与 issue / bug 的边界见 [AGENTS.md](../AGENTS.md)。

## 一个研究题长什么样

```
research/
  README.md              ← 本页：活跃题名索引
  <slug>/                ← 研究题（目录名 = 稳定 slug）
    README.md            ← 题名页（不是研究正文）
    2026-..-<slug>.md    ← 研究正文
```

题名页模板：

```markdown
---
status: 调研中
opened: YYYY-MM-DD
---

# <名头>：<一句话>

> 状态：调研中
> 问题：这轮研究要回答什么
> 消费者：<发起 / 使用它的卡、bug、Agent Note 或授权工作；写链接>
> 产出的卡：<研究结论落地后新立的卡；没有写 —>
> 结论：—（已定性时写一句话或链接）
> 归档：YYYY-MM-DD（归档后补）

## 材料
| 文件 | 作用 | 日期 |
|---|---|---|
| [YYYY-MM-DD-<slug>.md](YYYY-MM-DD-<slug>.md) | 一句话作用 | YYYY-MM-DD |
```

## 约定

- **slug**：小写 kebab-case，不带日期；归档不改名。
- **研究正文**：`YYYY-MM-DD-<slug>.md`，frontmatter 首字段 `topic`、第二字段 `intent`，不写 `status`。
- **材料**：题名页要逐份点名 `.md` 材料；资产（图片、原型）在题名页里按文件或目录点名。
- **消费者与产出的卡**：都写相对链接，没有就写 `—`。研究结论落地后，卡正文里再链回题名页。
- **归档**：最后一个活跃消费者离开后，`git mv` 整个题名目录到 `_archived/research/<slug>/`；题名页补 `> 归档：YYYY-MM-DD`，`status` 保持 `已定性`。

## 索引

| 研究题 | 一句话 |
|---|---|
| [第一轮 UX/UI 设计与迭代：老板先看哪三眼](ux-ui-v1-prototype/README.md) | 第一轮老板体验与按实现序号 01–08 累加的界面设计台账（8 个 tab） |
| [原始需求与阶段一：对得上吗、先做什么](requirements-v01-review/README.md) | 原始需求↔当前实现/拆分的对照、技术边界与阶段一计划依据 |
| [批次 Retro：24 个 bug 为什么在全绿门禁下一起漏过](bug-batch-retro/README.md) | 24 张已修卡的逃逸类聚类、有效防线与今后防范清单；含可重复的 Retro 方法 |

归档题名见 [_archived/research/README.md](../_archived/research/README.md)。

## 收什么 / 不收什么

- **收**：服务活跃卡、值得保留的调研材料；半成品合法。
- **不收**：抛弃型草稿；价值越过所有卡的长期参考（长期语义归 `docs/` 或 Agent Note）。
