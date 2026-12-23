---
status: 已修
severity: P2
opened: 2026-12-22
source: audit
---

# BUG-234：ARCHITECTURE「仓库与包结构」树漏 26 个现行源码文件

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L6 结构树穷举审计：ARCHITECTURE.md:70-131 的 engine 树只列 20/32 个 .ts、client 只列 5/19 个，漏 deal-economics-core.ts 等新 owner

## 症状

ARCHITECTURE.md:70-131 的「仓库与包结构」代码树：engine 实际 32 个 .ts，树只列 20 个（缺 12 个，含 deal-economics-core.ts、deal-finance-core.ts、deal-canvas-core.ts、connector-mapping.ts、ledger-signature.ts、remote-cache.ts、guard-policy.ts、quote-core.ts、rules-core.ts、session-matter-core.ts、session-evidence.ts、data-dir.ts）；client 实际 19 个，只列 5 个（缺 14 个，含 session-fusion.ts、toolview.ts、connector-model.ts、config-bay-view.ts 等）。树是新人查找文件的入口。

## 分诊与授权

- 严重级：P2 — 结构树过期，漏 26 个现行源码文件（若当示意则应明说）。
- 表面 / 边界：docs/design/ARCHITECTURE 结构树 / ④ 文档合同
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l6-c6-architecture-tree.ts（lead 复跑 exit 1）：

  engine 32 vs 树列 20（缺 12）；client 19 vs 树列 5（缺 14）

期望：树与当前 src/engine、src/client 一致（或明确标注只列示例）。

## 根因（假设 → 已证）

V6.1/连接器的新 owner 文件未回填进 ARCHITECTURE 树；无结构树↔目录对拍。

## 牵出的失败类

ARCHITECTURE 结构树过期第 1 次｜处置：待用户决定修复。


## 修法

将 ARCHITECTURE.md 仓库与包结构树同步为当前全部 32 个 src/engine/*.ts、19 个 src/client/*.ts 与 5 个 src/tools/*.ts 文件。

## 修复判据

src/engine、src/client、src/tools 全部现行 .ts 文件均在 ARCHITECTURE.md 结构树列出。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-234

```json fix-evidence
{
  "changes": [
    "docs/design/ARCHITECTURE.md"
  ],
  "red": {
    "command": "node /tmp/l6-c6-architecture-tree.ts",
    "exit": 1,
    "output": "ARCHITECTURE tree missing 26 source files"
  },
  "green": {
    "command": "node -e \"const fs=require('fs'),p=require('path');const doc=fs.readFileSync('docs/design/ARCHITECTURE.md','utf8');for(const d of ['engine','client','tools']){for(const f of fs.readdirSync(p.join('packages/dsh-deals-butler/src',d))){if(f.endsWith('.ts')&&!doc.includes(f)){console.error('missing',d,f);process.exit(1)}}}\"",
    "exit": 0
  },
  "guard": {
    "path": "docs/design/ARCHITECTURE.md"
  }
}
```
