# bugs/ · 活跃缺陷卡

> 一文件一张卡：`BUG-<NNN>-<slug>.md`。修完 `git mv` 到 [`../_archived/fixed_bugs/`](../_archived/fixed_bugs/README.md)，文件名/正文不改；确认未修 → [`../_archived/suspended_bugs/`](../_archived/suspended_bugs/README.md)。归档是移动不是复制：之后跑 `pnpm bug:index`，活跃表不再列该卡；活跃区不留副本/摘要行。新号用 `pnpm backlog:next-bug-id`。
> 规矩 = [`../README.md`](../README.md) · 子树协议 = [`../AGENTS.md`](../AGENTS.md) · 方法 = [`../methods/bug-to-fix.md`](../methods/bug-to-fix.md)。

## 来源分类

`source` 是 frontmatter 机器可读正本，`## 抓法` 写具体怎么抓到；每张卡只记一个主要来源。

| `source` | 来源 | 定义 | 本批数量 |
|---|---|---|---|
| runtime | 运行态报障 | 用户或运行中的页面/服务直接报告、或在真实使用状态中暴露 | 0 |
| e2e | 端到端测试 | 隔离 harness + 真实浏览器/探针/CDP，在真实页面状态上操作并观察 | 0 |
| contract | 合同定向探索 | 先读合同/源码，再针对边界输入直接调用引擎、工具或 route resource 的临时脚本 | 0 |
| audit | 验收/流程审计 | 对照已归档卡的验收标准、现行文档和生成物，发现声明与实现不一致 | 0 |
| toolchain | 工具链自测 | 对 harness、build-dist、打包等开发工具做隔离自测 | 0 |
| gate | 既有门禁 | 被现有 `pnpm test`/`verify`/`gate-negative`/probe 当场拦住 | 0 |

## 建卡工具与去向

`pnpm bug:new --title "<标题>" --severity P0|P1|P2 --source <...> --how "<怎么抓到>" (--symptom "<症状>" | --body-file <正文.md>) [--slug <slug>]` 会分配编号、写 frontmatter、更新下方索引/来源计数。`--repro-file` 与 `tests/repro/` 已退役：确定性缺陷在所属正式测试用 `knownBug('BUG-NNN', ...)`（[tests/helpers/xfail.ts](../../tests/helpers/xfail.ts)）；跨边界缺陷在卡内 `## 复现` 写参数化探针命令。修好或挂起用 `pnpm bug:archive <BUG-ID> [--to fixed|suspended] [--reason ...]`（校验无残留 `knownBug()`、同步双索引）；`pnpm bug:index` 重建索引/计数；`pnpm bug:stats [--all] [--json]` 汇总。

进入 `修复落地` 前填 `去向：none` 或 `去向：implemented — [Agent Note](...)`。Note 资格按 [notes/README.md](../../notes/README.md#什么时候写)：只在修复留下**代码/测试/现行文档解释不了的持久决定理由**时才写/改 `notes/implemented/bug-fix/...`；机械性、局部性、局部 UI 调整默认 `none`，不按严重级或大小判断。查重/取代按 [notes/AGENTS.md](../../notes/AGENTS.md)。

## 活跃列表

<!-- bug-index:start -->
| 编号 | 严重级 | 来源 | 标题 | 状态 |
|---|---|---|---|---|
<!-- bug-index:end -->

## 缺陷通道

流程：**排查中 → 修复就绪 → 修复落地 → 已修**；方法 = [bug-to-fix](../methods/bug-to-fix.md)，守卫 = [checks/rules/backlog.ts](../../checks/rules/backlog.ts)。新建/修复范围以 [ROADMAP 当前阶段](../../docs/product/ROADMAP.md#当前阶段) 与根 [操作权限矩阵](../../AGENTS.md#操作权限矩阵) 为准；P1/P2 可自授权，P0 或需用户决定的触碰面转 `等人拍板`。当场修掉的不建档。

## 卡片模板

````markdown
---
status: 排查中
severity: P1
opened: YYYY-MM-DD
source: e2e
---

# BUG-<NNN>：<一句话标题>
> 严重级别：<P0｜P1｜P2>｜发现：YYYY-MM-DD｜状态：排查中

去向：<none ｜ implemented — Agent Note 链接>

## 症状
## 分诊与授权
- 严重级：…｜表面/边界：…｜DSH 不变量：…｜触及面：…｜授权：…
## 复现
## 根因（假设 → 已证）
## 牵出的失败类
## 修法
## 修复判据
## 修复落地（YYYY-MM-DD）
审查：<通过 — 审查者/日期/范围 | 跳过 — 理由>

```json fix-evidence
{
  "changes": ["<仓内文件>"],
  "red": { "command": "<同一判据命令>", "exit": 1, "output": "not ok …" },
  "green": { "command": "<同一命令>", "exit": 0 },
  "guard": { "path": "<永久守卫路径>" }
}
```
````

`fix-evidence.guard` 也允许 `{ "notMechanizable": "…", "trigger": "…" }`；红证先在旧实现/注入回归上跑非 0，绿证同一命令退出 0（退出码是 oracle）。修复后复发 = 引用旧卡的新卡，不重开已修卡。

`修复就绪` 及之后必须有 `## 复现`、`## 根因`、`## 修法`、`## 牵出的失败类`、`## 修复判据` 与 `授权：` 行；`修复落地`/`已修` 另有 `## 修复落地` 与 `json fix-evidence`；`已修` 另有 `审查：` 行。机械门禁只查形状。

## frontmatter

`status` 活跃：`排查中`/`修复就绪`/`修复落地`/`等人拍板`；归档：`已修`/`待修`。`severity`：`P0`（阻断主路径，永不自授权）/`P1`/`P2`。`opened`：发现日。`source`：见上。
