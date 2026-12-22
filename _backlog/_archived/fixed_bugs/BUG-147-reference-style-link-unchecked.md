---
status: 已修
severity: P2
opened: 2026-12-22
source: gate
---

# BUG-147：checkLinks 不查 Markdown 引用式链接：docs 加两条引用式死链后 verify 仍 exit 0

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-51 文档门禁：向 docs 加标准 Markdown 引用式死链看 verify。

## 症状

checkLinks 只匹配内联链接 ［text］（dest）：在 docs/verification/README.md 加两条死链（引文用全角括号的引用式写法 ［text］［ref］ + `［ref］: ./missing.md`，标准 Markdown 引用式）后 verify 仍 exit 0，不提 ghost 文件。

## 分诊与授权

- 严重级：P2 — 文档链接门禁形状缝：标准 Markdown 写法可留死链且全绿（不改业务结论）。
- 表面 / 边界：gate（checks/verify.ts checkLinks）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/gates-docs/repro-reference-style-link-unchecked.ts`（exit 1 = 缺陷复现）。

依据：checks/README.md 把「文档链接」列为 verify 的检查面。

## 根因（假设 → 已证）

已证 — verify.ts checkLinks 的 LINK 正则只匹配内联 ［text］（dest），不看引用式定义 `［ref］: path`。

## 修法

checkLinks 抽出 checkDestination 并扫描引用式定义行 [label]: dest "title"；repro 的 baseline 从 git archive HEAD 改为工作树快照（并钉 current-verification digest）。

## 牵出的失败类

同「文档链接扫描只看一种 Markdown 形态」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（引用式死链被 verify 报「本地链接不存在」）；修前 exit 1。
- 负控/邻接：有效引用式链接不误报；既有内联检查不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "checks/verify.ts",
    "tests/helpers/hunt2/gates-docs/repro-reference-style-link-unchecked.ts",
    "checks/gate-negative.ts",
    "checks/README.md",
    "tests/checks/gate-integrity-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/gates-docs/repro-reference-style-link-unchecked.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/gates-docs/repro-reference-style-link-unchecked.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-integrity-edge.contract.test.ts"
  }
}
```
