---
status: 已修
severity: P2
opened: 2026-12-20
source: audit
---

# BUG-045：OPERATIONS/ARCHITECTURE 仍写 probe:page:states 只固定检查两个非 demo 状态，page-states.ts 实际跑 4 个 fixture（缺报价、imperfect-reality 被漏述）

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

audit 对照：docs/design/ARCHITECTURE.md#验证层级与已知限制（L210）；docs/operations/OPERATIONS.md#验证与开发（L120）；docs/verification/VERIFICATION.md#当前验证（L5 写 4 fixtures）；跑 runtime/hunt/audit-docs-skills/repro-doc-drift.ts 的 AD-07 断言复现（同一事实的合同/实现/测试/文档对拍）

## 症状

ARCHITECTURE L210 与 OPERATIONS L120 都说只固定检查 missing-opportunities 与 empty-dir 两个；README L77/VERIFICATION L53 同样漏掉 missing-quotes/imperfect-reality。门禁实际覆盖比文字写的多，且同文件 L5 与 L120 自相矛盾。

预期：`probes/page-states.ts` cases 数组实际有 4 项：missing-opportunities、empty-dir、missing-quotes、imperfect-reality；VERIFICATION L5 也已写「4 fixtures」。

## 分诊与授权

- 严重级：P2 — P2：门禁覆盖说明不一致，读者无法据文档判断「缺报价/不完整现实状态」真实页面是否已覆盖；也可能让后续改门禁时漏掉未描述的两个 fixture。
- 表面 / 边界：合同与文档审计 / docs/design/ARCHITECTURE.md、docs/operations/OPERATIONS.md、README.md、docs/verification/VERIFICATION.md
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码/文档）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行卡内「复现文件」的 repro-AD-07.ts（同目录 audit-repro-doc-drift.ts 为共享探针）：

```sh
node tests/repro/<本卡编号>/repro-AD-07.ts
# exit 1 = 缺陷复现（调用同目录 audit-repro-doc-drift.ts）
```

合同依据：docs/design/ARCHITECTURE.md#验证层级与已知限制（L210）；docs/operations/OPERATIONS.md#验证与开发（L120）；docs/verification/VERIFICATION.md#当前验证（L5 写 4 fixtures）

## 根因（假设 → 已证）

- 已证：以上差异由 audit-repro-doc-drift.ts 的对应 AD-07 断言复跑；受影响文件：docs/design/ARCHITECTURE.md、docs/operations/OPERATIONS.md、README.md、docs/verification/VERIFICATION.md。
- 备注：自证伪：只写子集不等于写错，但「固定检查 X 与 Y 两个」的限定语是穷举表述，且与同文件 4 fixtures 冲突。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类同步声明/实现/证据；本轮只报不修。

## 修法

按合同/实现单一事实源回改文档、skill、合同账或输出；若是实现缺口则补齐该出口并加跨出口断言，不能只改文案掩盖。

## 修复判据

- 复现命令 exit 0；以上「预期」成立，AD-07 对应的 DRIFT 行消失。
- 邻接：引用的现行合同/代码/测试仍一致；补永久守卫（文案审计或实现断言）。

## 复现文件

- [repro-AD-07.ts](../../../tests/repro/BUG-045/repro-AD-07.ts)
- [audit-repro-doc-drift.ts](../../../tests/repro/BUG-045/audit-repro-doc-drift.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、合同指纹更新、verify 通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "docs/design/ARCHITECTURE.md",
    "docs/operations/OPERATIONS.md",
    "README.md",
    "docs/verification/VERIFICATION.md",
    "tests/checks/hunt-doc-fixes.contract.test.ts",
    "docs/verification/CONTRACT-TEST-MAP.md"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-045\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-045"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-045\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/hunt-doc-fixes.contract.test.ts"
  }
}
```
