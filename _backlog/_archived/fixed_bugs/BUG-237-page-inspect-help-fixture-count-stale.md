---
status: 已修
severity: P2
opened: 2026-12-22
source: audit
---

# BUG-237：page-inspect --help / probes/README / 合同测试标题仍说 5 个（差 2 个）或 2 个 fixture，实际 page-states 跑 4 个

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L7 文档×探针现状对拍：page-states 4 个 fixture（含 imperfect-reality），但 --help 枚举缺它、probes/README 说两个真实 fixture、tests 标题写 two fixtures

## 症状

ARCHITECTURE.md:222 / OPERATIONS.md:115,128 写 4 个 fixture，probes/page-states.ts:42-47 有 imperfect-reality；但 node probes/page-inspect.ts --help | grep -c imperfect-reality = 0（help 的 fixture 枚举 page-inspect.ts:57 只有 5 个），probes/README.md:13 的内置 fixture 列表也漏它、:14 写「跑两个真实 fixture…只证明这两个页面状态」，tests/checks/page-states.contract.test.ts:9 测试名也写 covers two fixtures。BUG-045 已修 ARCHITECTURE/OPERATIONS/README/VERIFICATION，但没改 probes/README、--help、测试名。

## 分诊与授权

- 严重级：P2 — 探针用法文档/帮助仍漏 fixture（读 help 的人不会知道可用的 4 个状态）。
- 表面 / 边界：probes page-inspect 帮助与 README / ④ 文档合同
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。

  node probes/page-inspect.ts --help | grep -c imperfect-reality  # 0，期望 1
  grep -c '两个真实 fixture' probes/README.md  # 1
  node probes/page-inspect.ts --fixture imperfect-reality --expand-all --json  # 可运行（page-states 用）

期望：help、probes/README 与测试标题都描述实际 4 个 fixture。

## 根因（假设 → 已证）

BUG-045 只改部分文档；probes/page-inspect.ts:57 枚举未补，probes/README.md:13-14 未改，测试名未改。

## 牵出的失败类

fixture 计数文档漂移第 2 次｜BUG-045 同题复发｜处置：待用户决定修复。


## 修法

同步 page-inspect --help、probes/README.md 与 page-states.contract.test.ts 标题及断言，全部对齐 page-states.ts 实际运行的 4 个 fixture（含 imperfect-reality）与 8 段 check:runtime probe。

## 修复判据

page-inspect --help 含 imperfect-reality；page-states.contract.test.ts 校验 4 个 fixture 与 8 段 probe。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-237

```json fix-evidence
{
  "changes": [
    "probes/page-inspect.ts",
    "probes/README.md",
    "tests/checks/page-states.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/checks/page-states.contract.test.ts",
    "exit": 1,
    "output": "page-inspect --help omitted imperfect-reality; probes/README and test title said two fixtures"
  },
  "green": {
    "command": "node --test tests/checks/page-states.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/page-states.contract.test.ts"
  }
}
```
