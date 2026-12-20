---
status: 已修
severity: P2
opened: 2026-12-20
source: audit
---

# BUG-042：ARCHITECTURE 仍写「面板仍没有会话内追问入口」，与已交付的 workspaceBinding 会话桥（带入会话核查/在会话中追问/周报节奏）矛盾

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

audit 对照：docs/design/ARCHITECTURE.md#首页界面（01）（L173）；docs/operations/OPERATIONS.md#首页三问（L43 描述 workspaceBinding / uiWorkspace.startSession / 草稿）；跑 runtime/hunt/audit-docs-skills/repro-doc-drift.ts 的 AD-04 断言复现（同一事实的合同/实现/测试/文档对拍）

## 症状

ARCHITECTURE L173 结尾：'证据抽屉…保留当前简报上下文；面板仍没有会话内追问入口。' 而 client 有 `sessionAskBtn: '在会话中追问'`、`sessionSandboxBtn: '带入会话核查'`，session-bridge 通过 `uiWorkspace.startSession` 预填草稿。同一文档 L60 也描述 client，未提这个入口，读者会误判能力范围。

预期：已交付的会话桥（V2-03）有「在会话中追问」「带入会话核查」按钮，`src/client/session-bridge.ts`、locales `sessionAskBtn/sessionSandboxBtn` 与 OPERATIONS L43 都证明其存在；ARCHITECTURE 不应再以现在时说没有入口。

## 分诊与授权

- 严重级：P2 — P2：这是已落地能力被写成未实现的现行合同矛盾，用户/评审按 ARCHITECTURE 会认为没有能力、测试或验收也不会覆盖。
- 表面 / 边界：合同与文档审计 / docs/design/ARCHITECTURE.md
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码/文档）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行卡内「复现文件」的 repro-AD-04.ts（同目录 audit-repro-doc-drift.ts 为共享探针）：

```sh
node tests/repro/<本卡编号>/repro-AD-04.ts
# exit 1 = 缺陷复现（调用同目录 audit-repro-doc-drift.ts）
```

合同依据：docs/design/ARCHITECTURE.md#首页界面（01）（L173）；docs/operations/OPERATIONS.md#首页三问（L43 描述 workspaceBinding / uiWorkspace.startSession / 草稿）

## 根因（假设 → 已证）

- 已证：以上差异由 audit-repro-doc-drift.ts 的对应 AD-04 断言复跑；受影响文件：docs/design/ARCHITECTURE.md。
- 备注：自证伪：这一句可能写于 01 期；但现在时文档未加时间限定，V2 已变更行为而没回写。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类同步声明/实现/证据；本轮只报不修。

## 修法

按合同/实现单一事实源回改文档、skill、合同账或输出；若是实现缺口则补齐该出口并加跨出口断言，不能只改文案掩盖。

## 修复判据

- 复现命令 exit 0；以上「预期」成立，AD-04 对应的 DRIFT 行消失。
- 邻接：引用的现行合同/代码/测试仍一致；补永久守卫（文案审计或实现断言）。

## 复现文件

- [repro-AD-04.ts](../../../tests/repro/BUG-042/repro-AD-04.ts)
- [audit-repro-doc-drift.ts](../../../tests/repro/BUG-042/audit-repro-doc-drift.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、合同指纹更新、verify 通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "docs/design/ARCHITECTURE.md",
    "tests/checks/hunt-doc-fixes.contract.test.ts",
    "docs/verification/CONTRACT-TEST-MAP.md"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-042\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-042"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-042\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/hunt-doc-fixes.contract.test.ts"
  }
}
```
