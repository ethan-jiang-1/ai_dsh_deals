---
status: 已修
severity: P2
opened: 2026-12-22
source: audit
---

# BUG-233：「6 类商业形态」与 7 个 archetypeId（schema enum）不一致

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L6 计数对拍：DATA-CONTRACT.md:253 写 6 类，DEAL_ARCHETYPE_IDS.length=7；schema enum 也 7 项，多处文档与 skill 同写 6 类

## 症状

DATA-CONTRACT.md:253 写「支持 6 类封闭正交商业基底」，:260 同段第 6 项又同时含 composite 与 general-fallback；DEAL_ARCHETYPE_IDS.length=7（fixed-delivery、trade-epc、recurring-saas、time-material、milestone-mfg、composite、general-fallback），analyze-schema.ts:259 的 enum 也 7 项。OPERATIONS.md:62、ARCHITECTURE.md:164、CONTRACT-TEST-MAP.md:17、deals-quote-negotiation SKILL.md:23 同样写「6 类/六类」。

## 分诊与授权

- 严重级：P2 — 模型可见技能/合同写六类，同一段却列 7 个 id（计数/清单错，不影响算账）。
- 表面 / 边界：docs / skill 计数 / ④ 文档合同
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l6-c4-archetype-count.ts（lead 复跑 exit 1）：

  DEAL_ARCHETYPE_IDS.length = 7；schema enum 7 项
  文档/skill 多处写 6 类

期望：写「7 类」或明确「6 类叶子单型 + composite 组合」。

## 根因（假设 → 已证）

DEAL_ARCHETYPE_IDS 加了 general-fallback 为第 7 项（或原本把 composite 与 general-fallback 合并计一类），文案未同步。

## 牵出的失败类

archetype 计数漂移第 1 次｜处置：待用户决定修复。


## 修法

统一 5 处文档与 skill 口径为「6 类叶子单型 + composite 组合（共 7 个 archetypeId）」。

## 修复判据

所有现行合同与 deals-quote-negotiation skill 对 archetype 数量口径一致。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-233

```json fix-evidence
{
  "changes": [
    "docs/design/DATA-CONTRACT.md",
    "docs/operations/OPERATIONS.md",
    "docs/design/ARCHITECTURE.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "packages/dsh-deals-butler/presets/deals/skills/deals-quote-negotiation/SKILL.md"
  ],
  "red": {
    "command": "node /tmp/l6-c4-archetype-count.ts",
    "exit": 1,
    "output": "DEAL_ARCHETYPE_IDS.length=7 vs docs claiming 6"
  },
  "green": {
    "command": "node -e \"const fs=require('fs');for(const f of ['docs/design/DATA-CONTRACT.md','docs/operations/OPERATIONS.md','docs/design/ARCHITECTURE.md','docs/verification/CONTRACT-TEST-MAP.md','packages/dsh-deals-butler/presets/deals/skills/deals-quote-negotiation/SKILL.md']){if(!fs.readFileSync(f,'utf8').includes('7 个'))process.exit(1)}\"",
    "exit": 0
  },
  "guard": {
    "path": "docs/design/DATA-CONTRACT.md"
  }
}
```
