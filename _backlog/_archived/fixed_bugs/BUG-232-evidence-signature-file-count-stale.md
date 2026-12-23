---
status: 已修
severity: P2
opened: 2026-12-22
source: audit
---

# BUG-232：EVIDENCE 的 ledgerSignature 覆盖文件数仍是 20，源码已 24 + 快照 + 缓存/L1

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L6 合同数字对拍：EVIDENCE.md:25 写覆盖 20 个关键表/规则/状态文件；ledger-signature.ts SIGNATURE_FILES.length=24 且还含快照与缓存/L1

## 症状

EVIDENCE.md:25 写「覆盖 asOf、quarter 及 20 个关键表/规则/状态文件」；ledger-signature.ts:17-44 的 SIGNATURE_FILES.length=24（第 21-24 项=数据源映射.json、readonly-guard-policy.json、缓存/L0/商机表.csv、缓存/L0/来源元数据.json），且 :183 哈希缓存/L1、:186 哈希快照/*.json。合同对指纹覆盖面的描述落后两代。

## 分诊与授权

- 严重级：P2 — 合同数字过时，影响对「同源签名是否覆盖某文件」的判断。
- 表面 / 边界：docs/design/EVIDENCE 合同 / ④ 文档合同
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l6-c3-signature-count.ts（lead 复跑 exit 1）：

  SIGNATURE_FILES.length = 24；第 21-24 项如上
  另哈希快照与 缓存/L1

期望：至少写 24 个关键文件（并说明快照/缓存 L1 也参与），或不要写死数字。

## 根因（假设 → 已证）

EVIDENCE.md 的数字没随 BUG-093/123/163/171/173 的覆盖面更新；没有「数字/清单↔源码」对拍。

## 牵出的失败类

合同计数漂移第 1 次｜处置：待用户决定修复。


## 修法

将 EVIDENCE.md 中 ledgerSignature 的覆盖说明从 20 个更新为 24 个关键表/规则/状态/缓存 L0 文件，以及 快照/ 与 缓存/L1/ 目录。

## 修复判据

EVIDENCE.md 不再写死过期的 20 个关键文件。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-232

```json fix-evidence
{
  "changes": [
    "docs/design/EVIDENCE.md"
  ],
  "red": {
    "command": "node /tmp/l6-c3-signature-count.ts",
    "exit": 1,
    "output": "SIGNATURE_FILES.length=24 vs EVIDENCE.md 20"
  },
  "green": {
    "command": "node -e \"const t=require('fs').readFileSync('docs/design/EVIDENCE.md','utf8');if(!t.includes('24 个')||t.includes('20 个关键'))process.exit(1)\"",
    "exit": 0
  },
  "guard": {
    "path": "docs/design/EVIDENCE.md"
  }
}
```
