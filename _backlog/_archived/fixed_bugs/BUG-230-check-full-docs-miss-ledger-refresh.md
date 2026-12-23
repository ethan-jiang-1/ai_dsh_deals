---
status: 已修
severity: P2
opened: 2026-12-22
source: audit
---

# BUG-230：check:full 的文档组成漏掉刚接入的 probe:ledger-refresh（README 还漏 probe:dsh-contract）

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L6 文档×package.json 对拍：check:runtime 已 8 段（含 probe:dsh-contract 与 probe:ledger-refresh），OPERATIONS:106 与 README:76/86 仍写旧组合

## 症状

package.json:38 的 check:runtime = probe:dsh-contract && probe:harness && probe:page && probe:page:states && probe:v2 && probe:overlay && probe:schedule && probe:ledger-refresh；OPERATIONS.md:106 的 check:full 说明缺 probe:ledger-refresh；README.md:76/86 还缺 probe:dsh-contract 与 probe:ledger-refresh。与最新 VERIFICATION 记录的 LEDGER quick refresh PASS 自相矛盾。BUG-044 修过旧版 check:full 组成漏列，BUG-182 新接 probe:ledger-refresh 时只改 package.json 与 probes/README.md。

## 分诊与授权

- 严重级：P2 — 文档把完整首跑门禁写成不包含新守卫的组合。
- 表面 / 边界：docs OPERATIONS / README 门禁清单 / ④ 文档合同
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l6-c1-check-full-docs.ts（lead 复跑 exit 1）：

  package.json check:runtime 含 8 段
  OPERATIONS:106 缺 probe:ledger-refresh；README:76 缺 dsh-contract 与 ledger-refresh

期望：文档列全 check:runtime 已接的 8 段 probe，或至少与 package.json / 最新 VERIFICATION 一致。

## 根因（假设 → 已证）

文档未随 BUG-182 的接线同步更新；无「package.json check:runtime 段 ↔ 文档」的机器对拍。

## 牵出的失败类

check:full 文档组成漏列第 3 次｜BUG-044/182 同题复发｜处置：待用户决定修复。


## 修法

同步 OPERATIONS.md 与 README.md 的 check:full 组成清单，补全 probe:dsh-contract 与 probe:ledger-refresh（与 package.json 的 8 段 probe + probe:dist 完全一致）。

## 修复判据

README.md 与 OPERATIONS.md 均完整列出 check:runtime 全部 8 段 probe。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-230

```json fix-evidence
{
  "changes": [
    "docs/operations/OPERATIONS.md",
    "README.md"
  ],
  "red": {
    "command": "node /tmp/l6-c1-check-full-docs.ts",
    "exit": 1,
    "output": "OPERATIONS missing probe:ledger-refresh; README missing probe:dsh-contract & probe:ledger-refresh"
  },
  "green": {
    "command": "node -e \"const r=require('fs').readFileSync('README.md','utf8'),o=require('fs').readFileSync('docs/operations/OPERATIONS.md','utf8');for(const p of ['probe:dsh-contract','probe:harness','probe:page','probe:page:states','probe:v2','probe:overlay','probe:schedule','probe:ledger-refresh']){if(!r.includes(p)||!o.includes(p))process.exit(1)}\"",
    "exit": 0
  },
  "guard": {
    "path": "docs/operations/OPERATIONS.md"
  }
}
```
