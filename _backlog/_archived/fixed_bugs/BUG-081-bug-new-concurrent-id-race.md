---
status: 已修
severity: P2
opened: 2026-12-20
source: toolchain
---

# BUG-081：并发 bug:new 取号无原子性：20 个同时建卡得到 4 组重复 BUG 编号，backlog:verify 直接变红

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变异式反审 + RE-51 Runner 元验证：在临时副本里故意违反门禁/合同，跑真实 verify/backlog:verify/CLI；复现脚本 01-concurrent-bug-ids.ts（exit 1 = 门禁没拒绝）

## 症状

20 个 worker 先 import tools/bugs.ts，在共享 go 文件屏障后同时 createBug：最终生成 20 张卡、4 组重复编号（本次 BUG-065（×2）、BUG-068（×2）、BUG-070（×2）、BUG-072（×2））；8 个 worker 因 EEXIST/索引竞态失败；backlog:verify 报 6 problem(s)（BUG 编号重复 + 索引没有列出若干新卡）。顺序先后建卡本身正常，只有并发时复现。

预期：两个并发建卡请求拿到的编号必须互不相同；BUG 编号唯一（verifyBugCard 的 seenBugIds 会查重），索引也完整。

## 分诊与授权

- 严重级：P2 — P2 — CLI 的数据完整性问题：编号唯一性与活跃索引在并发下被破坏，后续 backlog:verify 红；多 agent 并发 run bug:new 是现实的（当前 hunt 就有多 agent）。
- 表面 / 边界：工具链 / 门禁与发布工具 / ④ 临时副本上的真门禁命令（keyless）
- DSH 不变量：不适用（仓库门禁形状）
- 触及面：none（仅报告，未改产品源码/门禁）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/01-concurrent-bug-ids.ts
# exit 1 = 缺陷复现（临时副本，不改真实仓库）
```

合同依据：_backlog/bugs/README.md:5（新号 = 盘上活跃与归档 BUG 卡的最大号 + 1）；checks/backlog.ts:793-813（nextBugId）；tools/README.md:18

## 根因（假设 → 已证）

checks/backlog.ts:793-813（nextBugId 扫描目录后返回，无锁/无占位）；tools/bugs.ts:232-250（取号到 writeFileSync 之间无临界区，flag:"wx" 只挡同 slug 同路径）

同一根因还会让并发 refreshBugIndex 互相截断 README（roll 输出可见 missing index entries）。可修：按 ID 名 O_EXCL 占位（固定名，不含 slug）再重试，或对 _backlog/bugs 加跨进程锁。

未验证边界：未用真实 pnpm 并发的启动成本重复多轮；脚本直接调用同一 createBug 入口。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补门禁负控；本轮只报不修。

## 修法

把「故意违规应被拒绝」的变异固化成 gate-negative 反例；修门禁时用真实入口/解析后的语义，不用字符串存在性。

## 修复判据

- 复现命令 exit 0（即变异被门禁拒绝）；以上预期成立。
- 正常仓库仍通过 pnpm check；补永久 gate-negative 反例。

## 复现文件

- [01-concurrent-bug-ids.ts](../../../tests/repro/BUG-081/01-concurrent-bug-ids.ts)
- [repro-common.ts](../../../tests/repro/BUG-081/repro-common.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控与全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "tools/bugs.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-081/01-concurrent-bug-ids.ts",
    "exit": 1,
    "output": "bug reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-081/01-concurrent-bug-ids.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/repro/BUG-081/01-concurrent-bug-ids.ts"
  }
}
```
