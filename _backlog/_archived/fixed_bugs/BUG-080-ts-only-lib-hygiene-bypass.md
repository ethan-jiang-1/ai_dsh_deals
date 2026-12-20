---
status: 已修
severity: P1
opened: 2026-12-20
source: gate
---

# BUG-080：TypeScript-only 与 tracked hygiene 同时漏掉 lib/：force-add 手写 .js 到 packages/.../lib，verify 与 hygiene 全绿

> 严重级别：P1｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变异式反审 + RE-51 Runner 元验证：在临时副本里故意违反门禁/合同，跑真实 verify/backlog:verify/CLI；复现脚本 09-ts-only-lib-hygiene.ts（exit 1 = 门禁没拒绝）

## 症状

在副本写入 packages/dsh-deals-butler/lib/handwritten-source.js，git init + git add -f：verifyTrackedHygiene({root}) 返回 { skipped:false, problems: [] }（tracked:1），node checks/verify.ts exit 0。原因：verify.ts 的 walk() 跳过任意名为 lib 的目录（checks/verify.ts:237），checkTypeScriptOnly 只走 walk 的结果（:447-453）；hygiene.ts 的 TRACKED_FORBIDDEN 没有 lib 条目（:5-12）。

预期：lib/ 里的手写 .js 违反 TS-only；即使被 git add -f 跟踪，也应由 verify 的 TypeScript-only 或 hygiene 追踪文件卫生拦下（或 flag 被 force-add 的生成物）。

## 分诊与授权

- 严重级：P1 — P1 —「只用 TypeScript」是 AGENTS 硬约束，也是这仓最近的迁移承诺；一个手写/提交的 lib JS 完全同时绕过 TypeScript-only 与 hygiene 两个门。
- 表面 / 边界：工具链 / 门禁与发布工具 / ④ 临时副本上的真门禁命令（keyless）
- DSH 不变量：不适用（仓库门禁形状）
- 触及面：none（仅报告，未改产品源码/门禁）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/09-ts-only-lib-hygiene.ts
# exit 1 = 缺陷复现（临时副本，不改真实仓库）
```

合同依据：AGENTS.md:26（技术硬约束 10：只接受 TypeScript 源文件；不提交手写 .js/.mjs/.cjs；lib/ 只允许 pnpm build 生成且 gitignored）；docs/design/ARCHITECTURE.md:29

## 根因（假设 → 已证）

checks/verify.ts:237（walk 跳过 lib）、:447-457（only TS）、checks/hygiene.ts:5-12（无 lib 规则）

与 BUG-020（README 过期）不同。另：`.agents/skills/**/*.js`、仓库根手写 .js 也不在 sourceDirs 里（本卡未作独立复现，只备注）。修复可把 lib 中的 .js 检查改为「带 GENERATED 头/与 src 编译一致」或把 lib 加 hygiene 禁止跟踪规则。

未验证边界：只在副本里 git init + add -f；没有触碰真实 index/仓库。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补门禁负控；本轮只报不修。

## 修法

把「故意违规应被拒绝」的变异固化成 gate-negative 反例；修门禁时用真实入口/解析后的语义，不用字符串存在性。

## 修复判据

- 复现命令 exit 0（即变异被门禁拒绝）；以上预期成立。
- 正常仓库仍通过 pnpm check；补永久 gate-negative 反例。

## 复现文件

- [09-ts-only-lib-hygiene.ts](../../../tests/repro/BUG-080/09-ts-only-lib-hygiene.ts)
- [repro-common.ts](../../../tests/repro/BUG-080/repro-common.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控与全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "checks/hygiene.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-080/09-ts-only-lib-hygiene.ts",
    "exit": 1,
    "output": "bug reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-080/09-ts-only-lib-hygiene.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/repro/BUG-080/09-ts-only-lib-hygiene.ts"
  }
}
```
