---
status: 已修
severity: P2
opened: 2026-12-20
source: gate
---

# BUG-090：新测试文件不用 *.test.ts 名字（如 new-thing.spec.ts）时 checkTestNaming 看不到、pnpm test 也永不执行

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变异式反审 + RE-51 Runner 元验证：在临时副本里故意违反门禁/合同，跑真实 verify/backlog:verify/CLI；复现脚本 13-test-name-spec-blind.ts（exit 1 = 门禁没拒绝）

## 症状

新增 tests/engine/new-thing.spec.ts（内容是必失败的 node:test）→ verify exit 0；package.json 的 test 脚本是 `pnpm build && node --test "tests/**/*.test.ts"`，只匹配 .test.ts，该文件不在其中。checkTestNaming 只遍历 *.test.ts（endsWith），因此 .spec.ts 连规则都不触发，命名/type 段要求静默失效。

预期：tests/ 下新增测试文件必须被 checkTestNaming 检查（必须 <subject>.<type>.test.ts），不符合应红；任何新测试也应会被 pnpm test 的执行 glob 命中。

## 分诊与授权

- 严重级：P2 — P3 — 一个新测试可以既不守 type 段规则也永不被执行；属于门禁形状盲区，但要开发者写出非 .test.ts 名字才会触发。
- 表面 / 边界：工具链 / 门禁与发布工具 / ④ 临时副本上的真门禁命令（keyless）
- DSH 不变量：不适用（仓库门禁形状）
- 触及面：none（仅报告，未改产品源码/门禁）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/13-test-name-spec-blind.ts
# exit 1 = 缺陷复现（临时副本，不改真实仓库）
```

合同依据：tests/AGENTS.md（新测试统一 <subject>.<type>.test.ts）；checks/README.md:7（新测试文件名 type 段）；checks/verify.ts:489-500；package.json:11

## 根因（假设 → 已证）

checks/verify.ts:492-499（只 walk .test.ts）；package.json:11（test glob tests/**/*.test.ts）

与 .test.ts 命名规则不是同一件事：此文件连被检查的机会都没有。修法：checkTestNaming 遍历 tests 下所有 .ts/.mts 测试候选并验证命名，或对不匹配 test glob 的 *.spec.ts / *.test.mts 报错。

未验证边界：未跑整包 pnpm test（会 build）；按脚本 glob 与文件名判断不会包含。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补门禁负控；本轮只报不修。

## 修法

（候选原标 P3；本仓 bug 卡 severity 枚举只有 P0/P1/P2，按 P2 记录低优先。）

把「故意违规应被拒绝」的变异固化成 gate-negative 反例；修门禁时用真实入口/解析后的语义，不用字符串存在性。

## 修复判据

- 复现命令 exit 0（即变异被门禁拒绝）；以上预期成立。
- 正常仓库仍通过 pnpm check；补永久 gate-negative 反例。

## 复现文件

- [13-test-name-spec-blind.ts](../../../tests/repro/BUG-090/13-test-name-spec-blind.ts)
- [repro-common.ts](../../../tests/repro/BUG-090/repro-common.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控与全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "checks/verify.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-090/13-test-name-spec-blind.ts",
    "exit": 1,
    "output": "bug reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-090/13-test-name-spec-blind.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/repro/BUG-090/13-test-name-spec-blind.ts"
  }
}
```
