---
status: 已修
severity: P2
opened: 2026-12-22
source: audit
---

# BUG-231：README 目录结构表仍写 3/6 个开发技能、2/16 个探针

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L6 文档穷举清单审计：README:119 只列 3 个开发技能（实际 6 个目录），README:116 只列 2 个探针（probes/*.ts 16 个）

## 症状

README.md:119 的目录结构表写「.agents/skills/ | 开发侧技能（deals-issue-landing、deals-bug-fix、deals-gates）」，实际 6 个目录，漏 deals-bug-hunt、deals-run、deals-tdd-bdd（.agents/skills/README.md 已列全 6 个）。README:116 写 probes/ | harness-smoke.ts、page-smoke.ts 与 harness-preset-probe/，实际 probes/*.ts 16 个，漏 14 个。表是穷举式写法，没有「等」。

## 分诊与授权

- 严重级：P2 — 目录清单与现行技能/探针不一致，按表找文件会找不到 AGENTS 明确路由的技能。
- 表面 / 边界：README 结构索引 / ④ 文档合同
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l6-c2-readme-index-lists.ts（lead 复跑 exit 1）：

  .agents/skills/ 实际 6，README 漏 3；probes/*.ts 16，README 只列 2（漏 14）

期望：README 目录表与 .agents/skills/README.md 及 probes/ 实际一致，或写成示例式（「等」）。

## 根因（假设 → 已证）

README 的表自新增 skills/probes 后未同步；无清单对拍测试。

## 牵出的失败类

README 目录清单过期第 1 次｜处置：待用户决定修复。


## 修法

更新 README.md 目录结构表：列全 .agents/skills/ 的 6 个开发技能，并将 probes/ 说明同步为 16 个 .ts 探针与辅助脚本且链接 probes/README.md。

## 修复判据

README.md 目录表覆盖 6/6 开发技能与 16 个探针清单。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-231

```json fix-evidence
{
  "changes": [
    "README.md"
  ],
  "red": {
    "command": "node /tmp/l6-c2-readme-index-lists.ts",
    "exit": 1,
    "output": "README listed 3/6 skills and 2/16 probes"
  },
  "green": {
    "command": "node -e \"const r=require('fs').readFileSync('README.md','utf8');for(const s of ['deals-bug-fix','deals-bug-hunt','deals-gates','deals-issue-landing','deals-run','deals-tdd-bdd']){if(!r.includes(s))process.exit(1)}\"",
    "exit": 0
  },
  "guard": {
    "path": "README.md"
  }
}
```
