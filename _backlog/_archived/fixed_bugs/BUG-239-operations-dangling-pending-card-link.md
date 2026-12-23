---
status: 已修
severity: P2
opened: 2026-12-22
source: audit
---

# BUG-239：OPERATIONS 说英文模式未翻译「见 待落地 卡」，但该卡不存在

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L7 文档悬空指针审计：OPERATIONS.md:22 写「英文模式未翻译，见 待落地 卡」；活跃 _backlog/issues 只有 connector issue + README，无该卡

## 症状

docs/operations/OPERATIONS.md:22 原文「（英文模式未翻译，见 待落地 卡）」；_backlog/issues/ 只有 connector issue 与 README，没有英文翻译待落地卡；grep -rn 英文模式 _backlog 不包含活跃卡（只有 archived）。属文档悬空指针。

## 分诊与授权

- 严重级：P2 — 文档指向不存在的待落地卡。
- 表面 / 边界：docs/operations OPERATIONS / ④ 文档合同
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。grep OPERATIONS.md:22 的「待落地 卡」；ls _backlog/issues/ 只有 connector issue + README；grep -rn 英文模式 _backlog 无活跃卡。

期望：删掉「见 待落地 卡」或补上对应活跃卡。

## 根因（假设 → 已证）

文档引用了一张从未建/已归档的卡，链接检查只查链接语法不查这个文字指针。

## 牵出的失败类

文档悬空指针第 1 次｜处置：待用户决定修复。


## 修法

移除 OPERATIONS.md 中英文模式未翻译句子里的悬空「见 待落地 卡」引用。

## 修复判据

OPERATIONS.md 不再引用不存在的英文模式 待落地 卡。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-239

```json fix-evidence
{
  "changes": [
    "docs/operations/OPERATIONS.md"
  ],
  "red": {
    "command": "node -e \"if(require('fs').readFileSync('docs/operations/OPERATIONS.md','utf8').includes('见 `待落地` 卡'))process.exit(1)\"",
    "exit": 1,
    "output": "OPERATIONS.md contained dangling reference to nonexistent 待落地 card"
  },
  "green": {
    "command": "node -e \"if(require('fs').readFileSync('docs/operations/OPERATIONS.md','utf8').includes('见 `待落地` 卡'))process.exit(1)\"",
    "exit": 0
  },
  "guard": {
    "path": "docs/operations/OPERATIONS.md"
  }
}
```
