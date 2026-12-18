---
status: 已修
severity: P2
opened: 2026-12-18
source: contract
---

# BUG-006：`是否`字段接受 yes/true/1/no/0，把合同里的「未知」升格为明确判断

> 严重级别：P2｜发现：2026-12-18｜状态：已修

## 抓法

直接调用 parseBoolean 并用已见决策人=no 跑 runHealth，对照 DATA-CONTRACT 的是否字段规则。

## 症状

数据合同只允许 `是` / `否`，其它值应解析为未知（`null`），不能默认为否或是（`docs/design/DATA-CONTRACT.md:59`）。实现额外接受 `true/false/yes/no/y/n/1/0`。例：商机表 `已见决策人=no`、`已见预算口=是` 时，`runHealth` 的 `decisionChain` 变成 `已发现`（「尚未见到：拍板人」）而不是 `待核实`；合同同样适用于 `范围边界是否明确` 等使用 `parseBoolean` 的字段。

## 分诊与授权

- 严重级：P2 — 输入书写不合同，但会把未知变成明确风险，属于升降级口径错误。
- 表面 / 边界：engine/values（`parseBoolean`）→ health / quote / ② 行为
- DSH 不变量：fail-loud / 未知不升级为结论
- 触及面：现有数据合同写明的「是否」解析
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时引擎脚本

```sh
node /tmp/engine-core-probe/parseboolean-contract.ts
```

观测输出：

```text
parseBoolean("yes") = true
parseBoolean("1") = true
parseBoolean("true") = true
parseBoolean("no") = false
parseBoolean("0") = false
decisionChain with 已见决策人=no: {"state":"已发现","detail":"尚未见到：拍板人。","confidence":"推断"}
```

边界：引擎直接调用与 `runHealth`；不依赖真实页面。

## 根因（已证）

`values.ts` 的 `parseBoolean` 白名单包含合同之外的英文/数字值；`parseOpportunityRecord` 的 `decisionMakerSeen` / `budgetSeen` 与 `parseQuoteRecord` 的 `scopeDefined` 都复用该函数，因此未知值被升级为明确布尔。

## 牵出的失败类

同一机制第 1 次：合同之外的宽松输入被当成可判定值；应只有 `是`/`否` 两个合法值。

## 修法（初步）

将 `parseBoolean` 收窄为合同值（是否仍允许空/未知 → null），同步负向测试与受影响的健康/报价断言。

## 修复判据

是否字段只接受去空格后的 `是`/`否`；`yes`/`true`/`1`/`no`/`0` 等返回 null 并走 Unknown 降级；`是`/`否` 决策链结论不变。

## 修复落地（2026-12-18）

`parseBoolean` 改回数据合同的两个值；健康决策链的未知路径沿用现有降级。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/values.ts",
    "tests/engine/bugfix.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-006' tests/engine/bugfix.contract.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-006' tests/engine/bugfix.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/bugfix.contract.test.ts"
  },
  "baseline": "02361b3"
}
```
