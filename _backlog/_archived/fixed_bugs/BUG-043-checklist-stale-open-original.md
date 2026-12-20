---
status: 已修
severity: P2
opened: 2026-12-20
source: audit
---

# BUG-043：首页浏览器检查单仍要求「没有『打开原文』等未兑现按钮」，但打开原文正是 03 已交付功能，检查单会把正确 UI 判失败

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

audit 对照：docs/verification/VERIFICATION.md#首页浏览器检查单（L142）；docs/design/EVIDENCE.md#打开原文（L48 已交付原地打开原文）；跑 runtime/hunt/audit-docs-skills/repro-doc-drift.ts 的 AD-05 断言复现（同一事实的合同/实现/测试/文档对拍）

## 症状

`VERIFICATION.md` L142：「…抽屉显示来源种类、文件/定位、摘录、核对状态与推断原因；没有『打开原文』『采纳』等未兑现按钮。」人工按这份检查单走查时，正确显示的「打开原文」按钮会被当成缺陷。只有「采纳」仍确实未实现。

预期：`openOriginal: '打开原文'` 在 locales L449，`evidence-workbench.ts` L136 渲染该按钮；EVIDENCE L48 明确 03 已交付原地打开原文。检查单应把「打开原文」列为应有控件（或至少不再列为未兑现按钮）。

## 分诊与授权

- 严重级：P2 — P2：验收检查单的假阴性指令直接误伤已交付功能，人工验收结论会反着写。
- 表面 / 边界：合同与文档审计 / docs/verification/VERIFICATION.md
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码/文档）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行卡内「复现文件」的 repro-AD-05.ts（同目录 audit-repro-doc-drift.ts 为共享探针）：

```sh
node tests/repro/<本卡编号>/repro-AD-05.ts
# exit 1 = 缺陷复现（调用同目录 audit-repro-doc-drift.ts）
```

合同依据：docs/verification/VERIFICATION.md#首页浏览器检查单（L142）；docs/design/EVIDENCE.md#打开原文（L48 已交付原地打开原文）

## 根因（假设 → 已证）

- 已证：以上差异由 audit-repro-doc-drift.ts 的对应 AD-05 断言复跑；受影响文件：docs/verification/VERIFICATION.md。
- 备注：自证伪：这句可能针对 01 期无该按钮时的状态，但检查单没有日期/版本限定，且同一份 VERIFICATION.md 的 L80 已写 03 支持并验证了原文打开。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类同步声明/实现/证据；本轮只报不修。

## 修法

按合同/实现单一事实源回改文档、skill、合同账或输出；若是实现缺口则补齐该出口并加跨出口断言，不能只改文案掩盖。

## 修复判据

- 复现命令 exit 0；以上「预期」成立，AD-05 对应的 DRIFT 行消失。
- 邻接：引用的现行合同/代码/测试仍一致；补永久守卫（文案审计或实现断言）。

## 复现文件

- [repro-AD-05.ts](../../../tests/repro/BUG-043/repro-AD-05.ts)
- [audit-repro-doc-drift.ts](../../../tests/repro/BUG-043/audit-repro-doc-drift.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、合同指纹更新、verify 通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "docs/verification/VERIFICATION.md",
    "tests/checks/hunt-doc-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-043\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-043"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-043\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/hunt-doc-fixes.contract.test.ts"
  }
}
```
