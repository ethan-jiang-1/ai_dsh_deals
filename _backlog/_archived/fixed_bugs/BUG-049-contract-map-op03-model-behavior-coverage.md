---
status: 已修
severity: P2
opened: 2026-12-20
source: audit
---

# BUG-049：CONTRACT-TEST-MAP 的 OP-03 把「仅在用户明确要求后才创建 schedule」写成已证，实际证据只是对 skill 文案的正则 + schedule 服务探针

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

audit 对照：docs/verification/CONTRACT-TEST-MAP.md#条款账（L24 OP-03）；同文件 AR-04 的诚实未覆盖先例（L29 只能超真实会话观察）；跑 runtime/hunt/audit-docs-skills/repro-doc-drift.ts 的 AD-11 断言复现（同一事实的合同/实现/测试/文档对拍）

## 症状

证据仅 `tests/checks/weekly-rhythm.test.ts` 对 SKILL.md/OPERATIONS 做 `assert.match(..., /用户明确要求/)` 等文案正则，以及 `probes/schedule-smoke.ts` 以 Host schedule service 直接创建/删除三条任务的隔离探针。没有任何「用户没要求时不创建」的运行时断言；该栏却写 `—` 已覆盖。

预期：「仅在用户明确要求后创建」是模型行为，keyless 测试无法证明；要么断言 schedule 创建的运行时/模型层前置门，要么标「未覆盖 + 原因」（像 AR-04 一样）。

## 分诊与授权

- 严重级：P2 — P2：把不可由单测证明的模型行为标成已覆盖，正属于门禁的假覆盖；同样的理由已在 AR-04 如实标了未覆盖。
- 表面 / 边界：合同与文档审计 / docs/verification/CONTRACT-TEST-MAP.md
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码/文档）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行卡内「复现文件」的 repro-AD-11.ts（同目录 audit-repro-doc-drift.ts 为共享探针）：

```sh
node tests/repro/<本卡编号>/repro-AD-11.ts
# exit 1 = 缺陷复现（调用同目录 audit-repro-doc-drift.ts）
```

合同依据：docs/verification/CONTRACT-TEST-MAP.md#条款账（L24 OP-03）；同文件 AR-04 的诚实未覆盖先例（L29 只能超真实会话观察）

## 根因（假设 → 已证）

- 已证：以上差异由 audit-repro-doc-drift.ts 的对应 AD-11 断言复跑；受影响文件：docs/verification/CONTRACT-TEST-MAP.md。
- 备注：自证伪：weekly-rhythm 测试的确证明文档写了这句，也证明「说」不是「做」；如果 maintainer 认为文案即约束，应把该行改为部分未覆盖，而不是 —。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类同步声明/实现/证据；本轮只报不修。

## 修法

按合同/实现单一事实源回改文档、skill、合同账或输出；若是实现缺口则补齐该出口并加跨出口断言，不能只改文案掩盖。

## 修复判据

- 复现命令 exit 0；以上「预期」成立，AD-11 对应的 DRIFT 行消失。
- 邻接：引用的现行合同/代码/测试仍一致；补永久守卫（文案审计或实现断言）。

## 复现文件

- [repro-AD-11.ts](../../../tests/repro/BUG-049/repro-AD-11.ts)
- [audit-repro-doc-drift.ts](../../../tests/repro/BUG-049/audit-repro-doc-drift.ts)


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
    "command": "node --test --test-name-pattern \"BUG-049\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-049"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-049\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/hunt-doc-fixes.contract.test.ts"
  }
}
```
