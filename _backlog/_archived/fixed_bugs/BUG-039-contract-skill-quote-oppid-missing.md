---
status: 已修
severity: P2
opened: 2026-12-20
source: audit
---

# BUG-039：DATA-CONTRACT 输入格式表与 deals-data-contract skill 都漏了 报价单 的可选列 商机ID，合同自身与实现互相矛盾

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

audit 对照：docs/design/DATA-CONTRACT.md#输入格式（L50）；同文件 #M1-生意总览（L185 明说 `报价/报价单.csv` 可选列 `商机ID` 优先关联）；packages/dsh-deals-butler/presets/deals/skills/deals-data-contract/SKILL.md#目录（L18）；跑 runtime/hunt/audit-docs-skills/repro-doc-drift.ts 的 AD-01 断言复现（同一事实的合同/实现/测试/文档对拍）

## 症状

L50 的可选列只有「客户、报价日期」；deals-data-contract SKILL.md L18 逐一列了报价单所有列却同样没有「商机ID」。`table-specs.ts` 的 `quotes.optional` 含 `oppId`，`home.ts#resolveQuoteOpportunityId` 只在有 `商机ID` 时建立关联；没有该列时只能靠 `项目===商机名称` 唯一命中，项目名稍有差异就无声返回 null，报价→商机关联/联动徽标与 priorityAlerts 的 targetOpportunityId 全部丢失。

预期：输入格式表 L50 的 `报价/报价单.csv` 可选列应列 `商机ID`（TABLE_SPECS.quotes.optional = ['oppId','customer','quoteDate']，`table-specs.ts` L~91），且模型唯一的常驻数据合同 skill 也应列出该列，才能按 L185 的 crossBrief 关联约定准备数据。

## 分诊与授权

- 严重级：P2 — P2：不会让核心三问答错，但按文档/ skill 准备报价数据的人不会写 `商机ID`，V2 的报价—商机联动静默退化为名称精确匹配；合同同一文档两处自相矛盾，模型无文档可读时只相信该 skill。
- 表面 / 边界：合同与文档审计 / docs/design/DATA-CONTRACT.md、packages/dsh-deals-butler/presets/deals/skills/deals-data-contract/SKILL.md
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码/文档）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行卡内「复现文件」的 repro-AD-01.ts（同目录 audit-repro-doc-drift.ts 为共享探针）：

```sh
node tests/repro/<本卡编号>/repro-AD-01.ts
# exit 1 = 缺陷复现（调用同目录 audit-repro-doc-drift.ts）
```

合同依据：docs/design/DATA-CONTRACT.md#输入格式（L50）；同文件 #M1-生意总览（L185 明说 `报价/报价单.csv` 可选列 `商机ID` 优先关联）；packages/dsh-deals-butler/presets/deals/skills/deals-data-contract/SKILL.md#目录（L18）

## 根因（假设 → 已证）

- 已证：以上差异由 audit-repro-doc-drift.ts 的对应 AD-01 断言复跑；受影响文件：docs/design/DATA-CONTRACT.md、packages/dsh-deals-butler/presets/deals/skills/deals-data-contract/SKILL.md。
- 备注：自证伪：TABLE_SPECS.quotes.fields 里有 oppId，optional 有 oppId，且 L185 专门描述该列，所以不是有意废弃的字段；L50 的完整表格是其余 8 张表的字段正本，漏列就是漂移。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类同步声明/实现/证据；本轮只报不修。

## 修法

按合同/实现单一事实源回改文档、skill、合同账或输出；若是实现缺口则补齐该出口并加跨出口断言，不能只改文案掩盖。

## 修复判据

- 复现命令 exit 0；以上「预期」成立，AD-01 对应的 DRIFT 行消失。
- 邻接：引用的现行合同/代码/测试仍一致；补永久守卫（文案审计或实现断言）。

## 复现文件

- [repro-AD-01.ts](../../../tests/repro/BUG-039/repro-AD-01.ts)
- [audit-repro-doc-drift.ts](../../../tests/repro/BUG-039/audit-repro-doc-drift.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、合同指纹更新、verify 通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "docs/design/DATA-CONTRACT.md",
    "packages/dsh-deals-butler/presets/deals/skills/deals-data-contract/SKILL.md",
    "tests/checks/hunt-doc-fixes.contract.test.ts",
    "docs/verification/CONTRACT-TEST-MAP.md"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-039\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-039"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-039\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/hunt-doc-fixes.contract.test.ts"
  }
}
```
