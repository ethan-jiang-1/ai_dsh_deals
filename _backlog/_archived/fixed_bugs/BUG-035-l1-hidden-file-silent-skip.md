---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-035：L1 静默跳过点号/~ 开头的合法 .md，文件既不进 read 也不进 skipped 清单

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 边界：L1 下点号/波浪号开头的合法 .md 文件；walk 直接 continue，read 与 skipped 都为空，来源清单无痕

## 症状

walk 对 entry.name.startsWith('.') 或 '~' 直接 continue，不记录 skipped；loadL1Sources 返回 sources.read=[]、sources.skipped=[]，signals=0/ interactions=0，无任何提示。

预期：`原始资料/L1/.2026-12-01-客户甲-沟通.md` 是 L1 下的合法 .md，应被读取并生成信号/互动；即便产品选择忽略隐藏文件，也至少应在 skipped 中给原因。

## 分诊与授权

- 严重级：P2 — 证据文件被静默丢弃且来源清单无痕，用户无法知道「未见」是因为没文件还是被忽略；可使依赖该 L1 的风险/来源计数缺失。P2。
- 表面 / 边界：数据合同 / 引擎数据读取与解析 / ③ 行为（直接 engine 输入）
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node runtime/hunt/engine-parsers/repros/07-l1-hidden-file.ts
# exit 1 = 缺陷复现
```

合同依据：docs/design/DATA-CONTRACT.md#l1-本地只读导出 (L76: L1 下 .md/.markdown/.txt 递归扫描；L102: L1 文件放进已读/跳过清单)

## 根因（假设 → 已证）

packages/dsh-deals-butler/src/engine/l1.ts:205

合同并未声明忽略点号/~ 文件；无论业务意图如何，L1 已读/跳过清单的完整性合同要求列出。~ 文件也包含在跳过逻辑中。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫。

## 修法

对 `.`/`~` 开头的条目要么按合同正常读取，要么至少写入 skipped 并说明原因；不能静默 continue。若这是有意 ignore 规则，需写进 DATA-CONTRACT 的 L1 支持/跳过矩阵。

## 修复判据

- 复现命令 exit 0，且`原始资料/L1/.2026-12-01-客户甲-沟通.md` 是 L1 下的合法 .md，应被读取并生成信号/互动；即便产品选择忽略隐藏文件，也至少应在 skipped 中给原因。
- 负控：相邻合法写法/旧行为不回归；补永久守卫（见修法）。

## 复现文件

- [07-l1-hidden-file.ts](../../../tests/repro/BUG-035/07-l1-hidden-file.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/l1.ts",
    "tests/engine/hunt-parser-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-035\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-035"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-035\" tests/engine/hunt-parser-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/hunt-parser-fixes.contract.test.ts"
  }
}
```
