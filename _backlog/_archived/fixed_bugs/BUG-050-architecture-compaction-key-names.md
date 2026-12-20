---
status: 已修
severity: P2
opened: 2026-12-20
source: audit
---

# BUG-050：ARCHITECTURE 的 compaction 说明写成 head 4096/tail 1024，DSH 实际配置键名是 headChars/tailChars（preset 也已用对）

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

audit 对照：docs/design/ARCHITECTURE.md#DSH 原生维度全表（L58）；packages/dsh-deals-butler/presets/deals.patch.yml#compaction（L68–L70）；跑 runtime/hunt/audit-docs-skills/repro-doc-drift.ts 的 AD-12 断言复现（同一事实的合同/实现/测试/文档对拍）

## 症状

ARCHITECTURE L58 写「`thresholdChars` 8192、head 4096、tail 1024」；如果管理员照文档给 preset 加 `head`/`tail` 键，该配置键不在 DSH schema 中（不是 `headChars`/`tailChars`），行为会是默认而不是文档所述。

预期：DSH 0.3.0-rc.4 的 `dsh-compaction-tool-result-pruner` Config 只有 `thresholdChars` / `headChars` / `tailChars`；preset 已写 `headChars: 4096` / `tailChars: 1024`。

## 分诊与授权

- 严重级：P2 — P2：一份「DSH 原生维度全表」的属性名错误会误导 DSH 配置变更；当前 preset 未受影响所以是文档合同层面。
- 表面 / 边界：合同与文档审计 / docs/design/ARCHITECTURE.md
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码/文档）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行卡内「复现文件」的 repro-AD-12.ts（同目录 audit-repro-doc-drift.ts 为共享探针）：

```sh
node tests/repro/<本卡编号>/repro-AD-12.ts
# exit 1 = 缺陷复现（调用同目录 audit-repro-doc-drift.ts）
```

合同依据：docs/design/ARCHITECTURE.md#DSH 原生维度全表（L58）；packages/dsh-deals-butler/presets/deals.patch.yml#compaction（L68–L70）

## 根因（假设 → 已证）

- 已证：以上差异由 audit-repro-doc-drift.ts 的对应 AD-12 断言复跑；受影响文件：docs/design/ARCHITECTURE.md。
- 备注：自证伪：只是少写 Chars 后缀，但这正是 DSH Config 的键名；文档不是自然语言描述而是给出字段值。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类同步声明/实现/证据；本轮只报不修。

## 修法

按合同/实现单一事实源回改文档、skill、合同账或输出；若是实现缺口则补齐该出口并加跨出口断言，不能只改文案掩盖。

## 修复判据

- 复现命令 exit 0；以上「预期」成立，AD-12 对应的 DRIFT 行消失。
- 邻接：引用的现行合同/代码/测试仍一致；补永久守卫（文案审计或实现断言）。

## 复现文件

- [repro-AD-12.ts](../../../tests/repro/BUG-050/repro-AD-12.ts)
- [audit-repro-doc-drift.ts](../../../tests/repro/BUG-050/audit-repro-doc-drift.ts)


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
    "command": "node --test --test-name-pattern \"BUG-050\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-050"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-050\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/hunt-doc-fixes.contract.test.ts"
  }
}
```
