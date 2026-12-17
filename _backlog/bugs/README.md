# bugs/ · 活跃缺陷卡

> 一文件一张卡：`BUG-<NNN>-<slug>.md`。修完 `git mv` 到 [`../_archived/fixed_bugs/`](../_archived/fixed_bugs/README.md)，文件名不变、内容不重写。调查过、修复未确认的缺陷 `git mv` 到 [`../_archived/suspended_bugs/`](../_archived/suspended_bugs/README.md)。
> 编号规则与取号：新号 = 盘上活跃与归档 BUG 卡的最大号 + 1，直接运行 `pnpm backlog:next-bug-id`。
> 规矩手册 = [`../README.md`](../README.md)；本区子树指令 = [`../AGENTS.md`](../AGENTS.md)；方法 = [`../methods/bug-to-fix.md`](../methods/bug-to-fix.md)。

## 活跃列表

（暂无活跃缺陷）

## 最近归档

（暂无）

完整归档目录见 [_archived/fixed_bugs/README.md](../_archived/fixed_bugs/README.md) 与 [_archived/suspended_bugs/README.md](../_archived/suspended_bugs/README.md)。

## 缺陷通道

当前阶段能否新建或推进缺陷卡，以 [ROADMAP 当前阶段](../../docs/ROADMAP.md#当前阶段) 和 [AGENTS 操作权限矩阵](../../AGENTS.md#操作权限矩阵) 为准；P1/P2 发现可以建卡，修复范围按矩阵。

1. **建卡（排查中）**：先写症状。当场修掉的不建档——若属于已获用户授权任务的职责范围，随任务执行；延后且需要自授权处理的缺陷才建卡。缺口在第 0 处：先判表面/边界（数据合同/引擎 · Host 工具 · preset/skills · client 面板 · 安装与 DSH 版本），不要先猜根因。
2. **修复就绪**：复现状态 + 根因证据 + 类决策 + 修法 + 非空 `## 修复判据` + 分诊授权。P1/P2 修理型能否自授权、哪些触碰面需用户决定，以 [AGENTS 操作权限矩阵](../../AGENTS.md#操作权限矩阵) 为准。
3. **修复落地**：同一判据上红证（exit≠0）→ 绿证（exit 0）→ 守卫；修复已进树。卡内必须有 `json fix-evidence` 块。
4. **已修**：修复判据满足、证据记录、审查或跳过已记、去向成立；与归档同变更。

## 卡片模板

````markdown
---
status: 排查中
severity: P1
opened: YYYY-MM-DD
---

# BUG-<NNN>：<一句话标题>

> 严重级别：<P0｜P1｜P2>｜发现：YYYY-MM-DD｜状态：排查中

## 症状
观察到什么错误行为、在哪个入口、如何复现。

## 分诊与授权
- 严重级：<P0｜P1｜P2> — 为什么是这个级别
- 表面 / 边界：<数据合同/引擎｜Host 工具｜preset/skills｜client 面板｜安装/DSH 版本> / <② 行为｜③ 注册｜④ 真挂载｜真实安装｜真实会话>
- DSH 不变量：<fail-loud｜model-visible ⟺ logged｜registrations are effects｜host read-only｜不适用>
- 触及面：<none｜入口链｜门禁与验收合同｜文档合同｜公共行为｜已记录决定>
- 授权：<自授权（P1/P2 修理型）｜等人拍板（用户日期放行）>

## 复现
复现状态：<稳定 — 命令｜间歇 — 证据包 + 读法｜未复现 — 读法协议 + 为什么仍可修>
边界：<同一表面/边界> — <命令或捕获>

## 根因（假设 → 已证）
机制层原因与证据。被证伪的假设连同撤回记录留在卡上。

## 牵出的失败类
同机制第 N 次｜处置：<类修 / 实例修与理由>。这个缺陷是哪类失败的探针。

## 修法
选定修法与所属层；为什么不是其他方案。

## 修复判据
做成什么样算修好：报告例 + 邻接变体 + 负控/互补态。

## 修复落地（YYYY-MM-DD）

```json fix-evidence
{
  "changes": ["<仓内文件路径>", "<对应测试/守卫路径>"],
  "red": { "command": "<同一判据命令>", "exit": 1, "output": "not ok …" },
  "green": { "command": "<同一命令>", "exit": 0 },
  "guard": { "path": "<永久守卫路径>" }
}
```
````

`fix-evidence` 的 `guard` 也允许 `{ "notMechanizable": "…", "trigger": "…" }`。红证必须先在旧实现或注入回归上跑出非 0 退出；绿证是同一命令退出 0。退出码是 oracle，不从输出文本里猜通过。修复后复发 = 引用旧卡的新卡，不重开已修卡。

## frontmatter

```yaml
---
status: 排查中
severity: P1
opened: YYYY-MM-DD
---
```

| 字段 | 内容 |
|---|---|
| `status` | 活跃区：`排查中` / `修复就绪` / `修复落地` / `等人拍板`；归档区：`已修` / `待修` |
| `severity` | `P0`（阻断主路径）/ `P1`（重要）/ `P2`（次要）；同时是授权边界，P0 永不自授权 |
| `opened` | 发现日 |
