---
status: 已修
severity: P2
opened: 2026-12-20
source: audit
---

# BUG-044：VERIFICATION「自动检查」表与当前门禁实况不符：176 测试 vs 209、16 notes/16 issue/24 bug vs 实际 19/22/29、39 staging vs 46；check:full 组成漏列 probe:v2 与 probe:overlay

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

audit 对照：docs/verification/VERIFICATION.md#自动检查（L9–L27）；docs/design/ARCHITECTURE.md#验证层级与已知限制（L207 条）；docs/design/ARCHITECTURE.md#DSH 原生维度全表（L49 条）；跑 runtime/hunt/audit-docs-skills/repro-doc-drift.ts 的 AD-06 断言复现（同一事实的合同/实现/测试/文档对拍）

## 症状

L13 写 176 项通过；L16 写 16 篇 Agent Notes / 16 张 issue / 24 个 bug（0 活跃）；L17 写 16 篇；L24 写 39 个 staging 文件；L25/L27 把 `pnpm check:full` 定义成 check + probe:harness + probe:page + probe:page:states + probe:schedule + probe:dist（不含 probe:v2/probe:overlay）；README L73/L83 与 OPERATIONS L120 也漏列。

预期：自动检查表是当前门禁清单：`node checks/verify.ts` 当前输出 19 notes、22 issues、13 methods、21 contract rows，tests 下 `test()` 声明 209 个，`_dist` 当前 46 个文件；bug 数正在被并发新建（写表时为 29、现更多），但 L16 的「24 个 bug（0 活跃 + 24 已修归档）」已不成立，因为当前活跃 bug 卡 > 0。package.json check:runtime 还跑 `probe:v2` 与 `probe:overlay`，check:full 因此包含它们。

## 分诊与授权

- 严重级：P2 — P2：验证记录与门禁清单过期会让读者低估已跑覆盖面（漏 probe:v2/overlay），也把实际 209 测试/19 notes/22 issues 的现状说成旧数；这是「当前验证」段的计数正本，不能被当作历史日志。
- 表面 / 边界：合同与文档审计 / docs/verification/VERIFICATION.md、docs/design/ARCHITECTURE.md、README.md、docs/operations/OPERATIONS.md
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码/文档）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行卡内「复现文件」的 repro-AD-06.ts（同目录 audit-repro-doc-drift.ts 为共享探针）：

```sh
node tests/repro/<本卡编号>/repro-AD-06.ts
# exit 1 = 缺陷复现（调用同目录 audit-repro-doc-drift.ts）
```

合同依据：docs/verification/VERIFICATION.md#自动检查（L9–L27）；docs/design/ARCHITECTURE.md#验证层级与已知限制（L207 条）；docs/design/ARCHITECTURE.md#DSH 原生维度全表（L49 条）

## 根因（假设 → 已证）

- 已证：以上差异由 audit-repro-doc-drift.ts 的对应 AD-06 断言复跑；受影响文件：docs/verification/VERIFICATION.md、docs/design/ARCHITECTURE.md、README.md、docs/operations/OPERATIONS.md。
- 备注：自证伪：VERIFICATION 顶部说计数以复跑为准且较早段落是历史，但「自动检查」表没有日期且是门禁正本；顶部 L5 自己已写 209 测试与 probe:v2/overlay，同文件直接冲突。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类同步声明/实现/证据；本轮只报不修。

## 修法

按合同/实现单一事实源回改文档、skill、合同账或输出；若是实现缺口则补齐该出口并加跨出口断言，不能只改文案掩盖。

## 修复判据

- 复现命令 exit 0；以上「预期」成立，AD-06 对应的 DRIFT 行消失。
- 邻接：引用的现行合同/代码/测试仍一致；补永久守卫（文案审计或实现断言）。

## 复现文件

- [repro-AD-06.ts](../../../tests/repro/BUG-044/repro-AD-06.ts)
- [audit-repro-doc-drift.ts](../../../tests/repro/BUG-044/audit-repro-doc-drift.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（AD-06 探针复跑，pnpm verify 通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "docs/verification/VERIFICATION.md",
    "docs/operations/OPERATIONS.md",
    "docs/design/ARCHITECTURE.md",
    "README.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "docs/product/ROADMAP.md"
  ],
  "red": {
    "command": "node tests/repro/BUG-044/repro-AD-06.ts",
    "exit": 1,
    "output": "AD-06 drifts"
  },
  "green": {
    "command": "node tests/repro/BUG-044/repro-AD-06.ts",
    "exit": 0
  },
  "guard": {
    "path": "docs/verification/VERIFICATION.md"
  }
}
```
