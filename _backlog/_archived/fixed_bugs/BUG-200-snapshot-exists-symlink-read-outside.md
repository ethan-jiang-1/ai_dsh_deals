---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-200：captureSnapshot 的 EEXIST 分支跟随数据目录外符号链接读取并回显快照 count

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L2 信任边界差分：快照/2026-12-17.json 是指向数据目录外 JSON 的符号链接；listSnapshots 正确拒绝，captureSnapshot 的 EEXIST 分支却读出外部 count=3

## 症状

快照/2026-12-17.json 经符号链接指向数据目录之外的 JSON 时：listSnapshots → skipped「快照文件经符号链接指向数据目录之外」；captureSnapshot → {status:'exists', count:3}，3 来自目录外 JSON。只回显 count，不返回外部内容，写入因 wx 失败也不会发生；但同一路径两出口的 containment 判定相反。DATA-CONTRACT.md:186「deals_snapshot 是唯一写入工具，只写 快照/」、:130「也不能经符号链接逃出数据目录」。

## 分诊与授权

- 严重级：P1 — 只读边界：数据目录外文件被读取并回显内容属性，违背路径 containment。
- 表面 / 边界：engine snapshot / ② 行为
- DSH 不变量：路径 containment
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l2-snapshot-existing-symlink.ts（lead 复跑 exit 0）：

  listSnapshots → skipped 快照文件经符号链接指向数据目录之外
  captureSnapshot → {"status":"exists","file":"快照/2026-12-17.json","capturedAt":"2026-12-17","count":3,"skipped":[]}

期望：不读目录外文件（按无效既有快照处理或报错，count 为空）。

## 根因（假设 → 已证）

snapshot.ts:230-249 的 EEXIST 分支 readFile(absolute) 未做 realpath/isPathInside；对照 listSnapshots（snapshot.ts:63-73）有 containment。

## 牵出的失败类

快照符号链接 containment 遗漏，第 1 次｜BUG-163/173 邻接（不同文件）｜处置：待用户决定修复。


## 修法

captureSnapshot 的 EEXIST 分支读取既有快照前先做 lstat 拒绝符号链接，再用 realpath + isPathInside 校验在数据目录内。

## 修复判据

既有快照为指向目录外文件的符号链接时返回 status=exists、count=null 且带 existingError，不泄漏外部 count。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-200

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/snapshot.ts",
    "tests/engine/intake-boundary.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/engine/intake-boundary.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-200: EEXIST 分支跟随符号链接读出目录外快照 count=3"
  },
  "green": {
    "command": "node --test tests/engine/intake-boundary.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/intake-boundary.contract.test.ts"
  }
}
```
