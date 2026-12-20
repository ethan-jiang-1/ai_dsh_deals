---
status: 已修
severity: P2
opened: 2026-12-20
source: gate
---

# BUG-086：check:full / CI 接线没被 pin：check:runtime 删掉 5 段 probe、workflow 改 `run: true` 仍全绿

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变异式反审 + RE-51 Runner 元验证：在临时副本里故意违反门禁/合同，跑真实 verify/backlog:verify/CLI；复现脚本 08-check-full-wiring-unpinned.ts（exit 1 = 门禁没拒绝）

## 症状

把 package.json 的 check:runtime 改成只有 `pnpm probe:page:states` → `node --test tests/checks/page-states.contract.test.ts` 仍 pass 1（它只 assert 含 page:states）、verify exit 0。把 workflow 的 `run: pnpm check:full` 换成 `run: echo "skipped"` → verify exit 0（verify 完全不读 workflow；其他测试也不读）。

预期：把 probe:harness / probe:page / probe:v2 / probe:overlay / probe:schedule 从 check:runtime 去掉，或让 CI 不跑 check:full，应有某个 keyless gate 或测试红。

## 分诊与授权

- 严重级：P2 — P2 — 一次接线编辑能让真实 harness/页面/schedule/V2/overlay/TGZ 门静默不再跑，而 `pnpm check` 与 CI 之外的本地门全绿。
- 表面 / 边界：工具链 / 门禁与发布工具 / ④ 临时副本上的真门禁命令（keyless）
- DSH 不变量：不适用（仓库门禁形状）
- 触及面：none（仅报告，未改产品源码/门禁）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/08-check-full-wiring-unpinned.ts
# exit 1 = 缺陷复现（临时副本，不改真实仓库）
```

合同依据：docs/operations/OPERATIONS.md:103,120（check:full = check + harness/page/page:states/schedule/dist；CI 必须跑它）；package.json:30-32；.github/workflows/verify.yml:24

## 根因（假设 → 已证）

tests/checks/page-states.contract.test.ts:9-15（唯一接线测试只查 page:states）；checks/verify.ts 无 workflow 读取；无 check:runtime 段清单断言

现有 gate-negative 的 check:runtime 接线变异只走 page-states.contract 测试，所以同样漏。修法：把 check:runtime 的段当常量列表断言、CI workflow 的 run 必须包含 check:full（或让 CI 直接调脚本）。

未验证边界：未真改 CI（无 GitHub runner）；在临时副本改 workflow 文本。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补门禁负控；本轮只报不修。

## 修法

把「故意违规应被拒绝」的变异固化成 gate-negative 反例；修门禁时用真实入口/解析后的语义，不用字符串存在性。

## 修复判据

- 复现命令 exit 0（即变异被门禁拒绝）；以上预期成立。
- 正常仓库仍通过 pnpm check；补永久 gate-negative 反例。

## 复现文件

- [08-check-full-wiring-unpinned.ts](../../../tests/repro/BUG-086/08-check-full-wiring-unpinned.ts)
- [repro-common.ts](../../../tests/repro/BUG-086/repro-common.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控与全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "tests/checks/page-states.contract.test.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-086/08-check-full-wiring-unpinned.ts",
    "exit": 1,
    "output": "bug reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-086/08-check-full-wiring-unpinned.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/page-states.contract.test.ts"
  }
}
```
