---
status: 已修
severity: P2
opened: 2026-12-20
source: audit
---

# BUG-048：CONTRACT-TEST-MAP 的 OP-05 宣称已证「数据目录与周快照不被删」，但两个证据文件只测 route/slot 生命周期，完全没有数据或快照断言

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

audit 对照：docs/verification/CONTRACT-TEST-MAP.md#条款账（L26 OP-05）；docs/operations/OPERATIONS.md#卸载与回退（L148：数据目录与本地快照不被删除）；跑 runtime/hunt/audit-docs-skills/repro-doc-drift.ts 的 AD-10 断言复现（同一事实的合同/实现/测试/文档对拍）

## 症状

`tests/host/route-lifecycle.host.test.ts` 只有 apply/dispose/re-apply 的 activeRoutes 计数；`tests/client/client-module.test.ts` 只有 locale/slot disposer 与字典项。两文件 grep 不到 `快照/`、`listSnapshots`、`captureSnapshot`，也没有删除/保留数据的断言。「周快照不被删」是一条无机器证据的声称。

预期：`verified` 列写「卸载/重载后 route、locale、slot 不残留；数据目录与周快照不被删」，证据列应至少有一个断言读取/保留数据目录或快照文件；或像 AR-04 一样标「未覆盖 + 原因」。

## 分诊与授权

- 严重级：P2 — P2：合同账被该栏 declare「—（已覆盖）」会让门禁看起来覆盖了数据保全行为；实际上是假覆盖，回归仍可漏过。
- 表面 / 边界：合同与文档审计 / docs/verification/CONTRACT-TEST-MAP.md
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码/文档）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行卡内「复现文件」的 repro-AD-10.ts（同目录 audit-repro-doc-drift.ts 为共享探针）：

```sh
node tests/repro/<本卡编号>/repro-AD-10.ts
# exit 1 = 缺陷复现（调用同目录 audit-repro-doc-drift.ts）
```

合同依据：docs/verification/CONTRACT-TEST-MAP.md#条款账（L26 OP-05）；docs/operations/OPERATIONS.md#卸载与回退（L148：数据目录与本地快照不被删除）

## 根因（假设 → 已证）

- 已证：以上差异由 audit-repro-doc-drift.ts 的对应 AD-10 断言复跑；受影响文件：docs/verification/CONTRACT-TEST-MAP.md。
- 备注：自证伪：卸载本身不触碰数据是设计常识，但这不是被断言的行为；本栏自己的规则要求「不能证明的写未覆盖 + 原因」，这里违反自己的规则。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类同步声明/实现/证据；本轮只报不修。

## 修法

按合同/实现单一事实源回改文档、skill、合同账或输出；若是实现缺口则补齐该出口并加跨出口断言，不能只改文案掩盖。

## 修复判据

- 复现命令 exit 0；以上「预期」成立，AD-10 对应的 DRIFT 行消失。
- 邻接：引用的现行合同/代码/测试仍一致；补永久守卫（文案审计或实现断言）。

## 复现文件

- [repro-AD-10.ts](../../../tests/repro/BUG-048/repro-AD-10.ts)
- [audit-repro-doc-drift.ts](../../../tests/repro/BUG-048/audit-repro-doc-drift.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、合同指纹更新、verify 通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "docs/verification/CONTRACT-TEST-MAP.md",
    "tests/checks/hunt-doc-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-048\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-048"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-048\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/hunt-doc-fixes.contract.test.ts"
  }
}
```
