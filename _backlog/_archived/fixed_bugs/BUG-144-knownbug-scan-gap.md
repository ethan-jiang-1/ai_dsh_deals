---
status: 已修
severity: P2
opened: 2026-12-22
source: gate
---

# BUG-144：knownBug 门禁只扫行首字面量：表达式形式或常量 ID 的 knownBug 对 verify 与 archive 完全不可见

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

RE-31 门禁变异：在 /tmp 副本写 const x = knownBug('BUG-999', ...) 与 knownBug(BUG_ID, ...) 看 scan。

## 症状

`checks/test-architecture.ts` 的 `KNOWN_BUG_CALL_RE` 只认行首字面量 `knownBug('BUG-NNN', ...)`：`const x = knownBug('BUG-999', ...)` 或 `knownBug(BUG_ID, ...)`（BUG_ID='BUG-999'）都看不到（xfailCount=0、problems=[]），无活跃卡时也通过；tools/bugs.ts archive 用同一个 scanKnownBugs，归档残留的这类 knownBug 也不拦。

## 分诊与授权

- 严重级：P2 — 3.0 新门禁的形状缝：knownBug 绑定的过期/归档引用会静默通过。
- 表面 / 边界：gate（test-architecture 扫描）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node tests/helpers/hunt2/gates-docs/repro-knownbug-scan-gap.ts`（exit 1 = 缺陷复现）。

依据：checks/test-architecture.ts 的「Every knownBug('BUG-NNN', ...) call must correspond to an active bug card」；同文件 KNOWN_BUG_CALL_RE 带 ^ 行锚点与字面量引号。

## 根因（假设 → 已证）

已证 — 只做行首字面量正则，不做标识符/AST；表达式形式或常量 ID 漏扫。

## 修法

knownBug 扫描改为去注释后「字面量掩码 + 全位置 knownBug( 扫描 + 第一实参解析」，支持表达式位置与同文件 const 字面量 ID；无法静态解析的 ID 报 problem。

## 牵出的失败类

同「knownBug 绑定校验只看字面量形状」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（两种写法都算 xfail 并报无活跃卡）；修前 exit 1。
- 负控/邻接：正常行首字面量与已有卡不被误报。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "checks/test-architecture.ts",
    "tests/checks/test-architecture.contract.test.ts",
    "checks/gate-negative.ts",
    "checks/README.md",
    "tests/checks/gate-integrity-edge.contract.test.ts"
  ],
  "red": {
    "command": "node tests/helpers/hunt2/gates-docs/repro-knownbug-scan-gap.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node tests/helpers/hunt2/gates-docs/repro-knownbug-scan-gap.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-integrity-edge.contract.test.ts"
  }
}
```
