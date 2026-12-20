---
status: 已修
severity: P2
opened: 2026-12-20
source: toolchain
---

# BUG-083：BUG 标题里含 `<!-- bug-index:end -->` 时，下一次 bug:new/bug:index 把活跃 bug 索引截断写坏，两个门禁仍绿

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变异式反审 + RE-51 Runner 元验证：在临时副本里故意违反门禁/合同，跑真实 verify/backlog:verify/CLI；复现脚本 03-bug-index-marker-injection.ts（exit 1 = 门禁没拒绝）

## 症状

先创建标题 `alpha <!-- bug-index:end --> injected` 的卡（成功，索引里原样出现 end 标记），再建第二张卡：README 出现 2 个 `<!-- bug-index:end -->`，区块内多出残行 `<!-- bug-index:end --> injected | 排查中 |`，表格被截断；`node checks/backlog.ts verify` 与 `node checks/verify.ts` 仍 exit 0（backlog:verify 的 activeBugIndexProblems 只检查区块内链接，不再 parse 表格）。

预期：标题是普通单行文本，不应被当作索引区块边界；新生成 README 的区块必须完整，不得出现重复 end 标记/残行；门禁应能发现损坏。

## 分诊与授权

- 严重级：P2 — P2 — 一次刷新后索引不再是合法表格，之后每次更新继续切片污染；backlog:verify 还绿。标题里出现 marker（比如反映此 bug 的卡）并非恶意输入。
- 表面 / 边界：工具链 / 门禁与发布工具 / ④ 临时副本上的真门禁命令（keyless）
- DSH 不变量：不适用（仓库门禁形状）
- 触及面：none（仅报告，未改产品源码/门禁）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/03-bug-index-marker-injection.ts
# exit 1 = 缺陷复现（临时副本，不改真实仓库）
```

合同依据：tools/bugs.ts:162-179（refreshBugIndex 用 <!-- bug-index:start/end --> 标记）；tools/README.md:11；_backlog/bugs/README.md 的「活跃列表」区块

## 根因（假设 → 已证）

tools/bugs.ts:174-177（text.indexOf(end) 取到标题内的首个 end 标记并 slice）；tools/bugs.ts:169（标题只 escape `|`，不转义 HTML comment/marker）

根因是一对字符串 marker 用 indexOf 做边界 + 不转义标题。可改为整行精确匹配 marker（只认独占行）并对标题做 HTML comment 转义。

未验证边界：未测标题带其他 HTML（如 `<script>`）的渲染影响。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补门禁负控；本轮只报不修。

## 修法

把「故意违规应被拒绝」的变异固化成 gate-negative 反例；修门禁时用真实入口/解析后的语义，不用字符串存在性。

## 修复判据

- 复现命令 exit 0（即变异被门禁拒绝）；以上预期成立。
- 正常仓库仍通过 pnpm check；补永久 gate-negative 反例。

## 复现文件

- [03-bug-index-marker-injection.ts](../../../tests/repro/BUG-083/03-bug-index-marker-injection.ts)
- [repro-common.ts](../../../tests/repro/BUG-083/repro-common.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控与全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "tools/bugs.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-083/03-bug-index-marker-injection.ts",
    "exit": 1,
    "output": "bug reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-083/03-bug-index-marker-injection.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/repro/BUG-083/03-bug-index-marker-injection.ts"
  }
}
```
