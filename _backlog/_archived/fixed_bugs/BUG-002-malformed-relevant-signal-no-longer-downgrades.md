---
status: 已修
severity: P1
opened: 2026-12-18
source: contract
---

# BUG-002：相关坏信号行在有有效候选时不再把竞品/关键人/承诺风险降为待核实

> 严重级别：P1｜发现：2026-12-18｜状态：已修

## 抓法

健康边界脚本：同一商机构造有效信号 + 坏日期相关信号/事实进展，直接跑 runHealth 对照降级合同。

## 症状

同一商机同时有一条能通过原文校验的相关信号和一条无法解析的相关信号行时，风险仍给结论而不是 `待核实`：

- 有效 `竞品提及` + 同一商机日期无效的 `竞品提及` → `competitor` 为 `已发现`/`已证实`，坏行只在 `unknowns`。
- 有效 `销售承诺` + 有效 `事实进展` + 同一商机日期无效的 `事实进展` → `promiseBubble` 为 `未见异常`，坏行只在 `unknowns`。

`docs/design/DATA-CONTRACT.md:200` 明确要求：信号表中有本商机（或无法归属到具体商机）的相关行无法解析时，对应的竞品/关键人/承诺风险降为待核实，「不能用『未见异常』盖过未知」。

## 分诊与授权

- 严重级：P1 — 风险结论会越过同商的未知信号直接成立或判无风险，属于证据降级规则失效。
- 表面 / 边界：engine/health（`evaluateSignalRisk`、`evaluatePromiseBubble`） / ② 行为
- DSH 不变量：fail-loud（未知不能静默升级为结论）
- 触及面：现有文档写明的风险降级行为
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时引擎脚本（无 repo 改动）

```sh
cd /tmp/health-l1-xlsx-probe
node case-competitor-malformed.ts
node case-signal-malformed.ts
```

观测输出：

```text
competitor -> 已发现 | 出现友商提及或比价：2026-11-01 竞品提及。
state: "未见异常", confidence: "推断",
detail: "最新销售承诺（2026-11-01）之后已有事实进展（2026-11-10）。"
signal unknowns: [ '信号表有 1 行无法解析：第 4 行' ]
```

边界：引擎行为；两脚本都直接 import `runHealth` 并构造临时数据目录。真实页面未点开这一场景，但 `deals_health` 与首页共用同一输出。

## 根因（已证）

- `evaluateSignalRisk` 只在 `candidates.length === 0` 分支检查 `malformedRelevant`；一旦有可验证候选就返回 `已发现`，坏行不再影响状态。
- `evaluatePromiseBubble` 在找到可验证的事实时提前返回 `未见异常`；`malformedFact` 只在该早退之后检查。

## 牵出的失败类

同一机制第 1 次：`unknowns` 与每单风险状态各自判断，混合「有效候选 + 坏相关行」时后者没有进入降级。需要类级补丁：任何相关坏行都应阻止同风险的技术性结论，不能只在不返回候选的分支处理。

## 修法（初步）

在返回竞品/关键人/承诺结论前检查同商机或无法归属的坏信号行；坏相关行存在时保留候选证据并把状态降为 `待核实`。修复判据应覆盖「有效 + 坏」与「无有效 + 坏」两种邻接。

## 修复判据

同一商机同时存在可校验候选与无法解析的相关信号行时，竞品/关键人风险仍为 `待核实`；有效承诺 + 有效事实进展 + 无法解析的事实进展时，承诺泡沫仍为 `待核实`；没有坏相关行的正常结论保持不变。

## 修复落地（2026-12-18）

在 `evaluateSignalRisk` 的已验证分支前、`evaluatePromiseBubble` 的事实进展早退前检查同商机/无法归属的坏相关行并降级。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/health.ts",
    "tests/engine/bugfix.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-002' tests/engine/bugfix.contract.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-002' tests/engine/bugfix.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/bugfix.contract.test.ts"
  },
  "baseline": "02361b3"
}
```
