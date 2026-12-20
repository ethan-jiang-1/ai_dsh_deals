---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-034：同名 .xlsx 悬空符号链接被 stat 当作不存在，静默回退读 CSV（违反“xlsx 存在但不可读时不回退 CSV”）

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变形：同名目标.xlsx 是悬空符号链接（lstat 存在、stat ENOENT），观察 xlsx→CSV 优先级；fileInfo 的 stat 把悬空链接当不存在，静默回退旧 CSV

## 症状

fileInfo 用 stat；悬空 symlink 的 stat 返回 ENOENT，被当成 exists:false（data.ts:21），loadTable 走 CSV 分支：status=read、file=销售/目标.csv、target=100，无 skipped/unused 提示。lstat 证明 xlsx 目录项存在。

预期：目录中存在 销售/目标.xlsx 条目但无法读取时，loadTable 应报告 error（xlsx 不可读），不得把 销售/目标.csv 当作当前表。

## 分诊与授权

- 严重级：P2 — 在 xlsx 与 CSV 并存时，坏掉的 xlsx 会被旧 CSV 静默替代，用户以为读到当前工作簿；这是合同专门禁止的回退。P2。
- 表面 / 边界：数据合同 / 引擎数据读取与解析 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-parsers/repros/05-xlsx-dangling-symlink-fallback.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#同名-xlsx-工作簿 (L67: .xlsx 存在但不可读时不回退 CSV；L40: xlsx 优先)

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/data.ts:16-23,41-57

这里的“存在”是 lstat 的目录项存在（symlink 悬空）；文件读取/extraction 本身未做。与 BUG-024（harness home symlink）不同表面。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫。

## 修法

`fileInfo` 用 lstat 识别同名 `.xlsx` 目录项是否存在（含悬空 symlink、权限错误），存在但无法 stat/realpath/读取时报 error 并进入 skipped，绝不回退 CSV；补 lstat 存在 + stat ENOENT 的回归。

## 修复判据

- 复现命令 exit 0，且目录中存在 销售/目标.xlsx 条目但无法读取时，loadTable 应报告 error（xlsx 不可读），不得把 销售/目标.csv 当作当前表。
- 负控：相邻合法写法/旧行为不回归；补永久守卫（见修法）。

## 复现文件

- [05-xlsx-dangling-symlink-fallback.ts](../../../tests/repro/BUG-034/05-xlsx-dangling-symlink-fallback.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/data.ts",
    "tests/engine/hunt-parser-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-034\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-034"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-034\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-parser-fixes.contract.test.ts"
  }
}
```
