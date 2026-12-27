---
status: 已修
severity: P1
opened: 2026-12-27
source: toolchain
---

# BUG-518：多条 Story Charter 声明的步骤/oracle 在 runner 无对应断言，整步缺失仍 PASS

> 严重级别：P1｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

逐条对照 charters.ts 与 runner.ts：06 的 1500 保存/恢复、09 的改额刷新、12 的详情渲染缺失；13 只查行数；wait 返回值被丢弃

## 症状

多条 Story Charter 在文字里声明的步骤 / oracle，在 runner 中没有对应断言（或只验计数），`e2e:charters` 只验 schema，所以 16 条「PASS」无法证明 charter 声称的事：

| charter 声明 | runner 实际 |
|---|---|
| US-V8-06 step3「修改 floorMarginBps 为 1500 保存，返回前台验证 15%，再恢复默认」；oracle「15.00% 底线实时传导…恢复默认成功」 | 只有 jump/return/CSRF；`grep floorMarginBps runner.ts` 只有 580 的 CSRF body 与 948+ 的 US-V8-12，无 1500 保存/恢复步骤 |
| US-V8-09 step1「修改盘上商机金额并点刷新，断言抽屉与首页实时看到新金额」 | 653-685 只做离线 SWR + 删除，不改金额 |
| US-V8-12 step1「依次切换 7 类原型并核验详情渲染」 | 897 行 `waitForSelector(...).catch(() => false)` 返回值被丢弃，随后 `seen.push(aid)` 无条件 → `visited=7/7` 只证明点过卡 |
| US-V8-13 step2「利润桥五行守恒（收入−直接−人力−其他=真实毛利）」 | 只查 `bridgeRows===5` 且文本含 8.86%，没做守恒加总 |
| US-V8-05「逐行核对到期日/应收/已收/待收金额与后端一致性」 | 只比 `payRows === payments.length`（行数） |
| US-V8-07 缺表矩阵「tableAvailability 布尔准确、缺表汇总字段为 null」 | 只 `ok===true && !NaN`，avail 仅写 summary |

## 复现

```sh
sed -n '240,254p' probes/e2e/charters.ts        # US-V8-06 step3 / oracle 原文
sed -n '559,594p' probes/e2e/runner.ts          # 06 的 runner：只到 csrfStatus===403
grep -n 'floorMarginBps' probes/e2e/runner.ts   # 无 1500 保存/恢复步骤
sed -n '890,908p' probes/e2e/runner.ts          # wait 返回值丢弃，seen.push 无条件
sed -n '1077,1088p' probes/e2e/runner.ts        # bridgeRows===5 即 ok，无加总
```

## 预期合同及出处

`probes/e2e/charters.ts` 各条 `steps` / `user_visible_oracle` / `backend_state_oracle` 本身就是合同（Gate 01：每条 step 必须有对应断言）；`docs/verification/E2E-ASSET-MAP.md` 说 charter 是「按需 Story Charter 探索与回放工作台」。charter 说验证了、runner 没验 = 证据不实（与已修 BUG-474–477 同类，但那些是过期文字，这是缺失断言）。

## 根因（假设 → 已证）

charter 是自然语言；`e2e:charters` 只验 schema/长度/去重，charter.steps 与 runner stepId 没有机器可校验的映射；`waitForSelector(...).catch(() => false)` 的返回值被丢弃没有 lint。W1 只刷新了文字，没有补断言。

已证：`runtime/triage-518-report.md` 对照当前 `charters.ts` / `runner.ts`：US-V8-06 无 1500 保存/恢复；US-V8-09 无改额刷新；US-V8-12 `waitForSelector` 结果丢弃后无条件 `seen.push`；US-V8-13 只查 `bridgeRows===5`；US-V8-05 只比行数；US-V8-07 矩阵只验 `ok===true && !NaN`。

## 修法

在 `probes/e2e/oracles.ts` 增加纯函数 oracle（逐行回款、利润桥守恒、缺表矩阵、原型详情渲染），由 `tests/probes/e2e-charter-oracles.unit.test.ts` 先红后绿；`runner.ts` 补回卡内六条缺失断言，并消费 oracle-critical `waitForSelector` 结果。不改 `pnpm e2e:charters` / Gate 01 schema。原卡「`e2e:charters` 校验每条 step/oracle 映射」与「禁止丢弃 waitForSelector 结果（lint）」属门禁/验收合同变更，需用户授权；本轮只做自授权子集。

## 牵出的失败类

同机制第 1 次｜处置：类修。Story Charter 声明的步骤/oracle 必须在 runner 有对应断言，计数代理不能冒充逐行/守恒/保存断言。相邻：已修 BUG-514–519。

## 去重

已修 BUG-474–477 修的是 V9 后 charter 的过期文字；无活跃卡。

## 修复判据

- charter 增加 `stepIds`（或 runner 导出 step 清单），`e2e:charters` 校验 charter 的每条 step/oracle 至少对应一个 runner 断言；
- 禁止丢弃 waitForSelector 结果（lint）；
- 逐条补回上述缺失断言（06 的 1500 保存/恢复、09 的改额刷新、12 的详情渲染、13 的五行守恒、05 的逐行金额、07 的 tableAvailability 字段）。

授权：用户授权（2026-12-27 授权补齐门禁改动并收口）

## 自授权子集落地（2026-12-27）

runner 已补回卡内六条缺失断言，oracle 单测 6/6 绿：

- US-V8-06 `studio-save-1500-and-restore`：`runtime/e2e-runs/20261227-133456-us-v8-06` — `savedFloor=1500, sandbox15=true, resetFloor=1200`
- US-V8-09 `amount-refresh-offline-swr-and-open-drawer-delete`：`runtime/e2e-runs/20261227-133623-us-v8-09` — `amountBefore=1200000000, amountAfter=1300000000, drawerHasNewAmt=true, cardHasNewAmt=true`
- US-V8-12 `studio-7-archetypes-and-moq`：`runtime/e2e-runs/20261227-133637-us-v8-12` — `rendered=7/7`
- US-V8-13 利润桥守恒：`runtime/e2e-runs/20261227-140954-us-v8-13` — `conservation delta=0`
- US-V8-05 逐行回款：`runtime/e2e-runs/20261227-133423-us-v8-05` — `payRows=2 amounts match backend`
- US-V8-07 缺表矩阵：`runtime/e2e-runs/20261227-133607-us-v8-07-v8-opps-only` — `availOk=true cashMissing=true` 且缺表现金字段为 null

`node --test tests/probes/e2e-charter-oracles.unit.test.ts` 退出 0。

## 修复落地（2026-12-27）

全部三项判据已落地：

1. runner 六条缺失断言补回并通过 oracle 单测（见上）。
2. `probes/e2e/charters.ts` 为全部 16 条 charter 增加 `runnerStepIds` 并新增 `validateCharterRunnerCoverage()`；`pnpm e2e:charters` 同时校验 Gate 01 与 runner `session.step('<id>', ...)` 覆盖。
3. `checks/rules/code-invariants.ts` 新增零容忍 AST 规则 `no-discarded-wait-for-selector`（扫 `probes/`），并修复 `probes/e2e/runner.ts` 唯一残留的丢弃式 `waitForSelector(...).catch(() => false)`；`checks/gate-negative.ts` 新增负控反例。

审查：跳过 — 用户授权直接收口，已过 `pnpm typecheck`、`pnpm e2e:charters`、`code-invariants.ts`、`e2e-toolkit.unit.test.ts` 与 `gate-negative` 正反例

```json fix-evidence
{
  "changes": [
    "probes/e2e/charters.ts",
    "probes/e2e/runner.ts",
    "checks/rules/code-invariants.ts",
    "checks/gate-negative.ts",
    "tests/probes/e2e-toolkit.unit.test.ts"
  ],
  "red": {
    "command": "node checks/rules/code-invariants.ts (pre-fix runner.ts:343 discarded waitForSelector)",
    "exit": 1,
    "output": "probes/e2e/runner.ts:343 discarded await session.waitForSelector(...).catch(() => false); charters lacked runnerStepIds coverage gate"
  },
  "green": {
    "command": "pnpm e2e:charters && node checks/rules/code-invariants.ts && node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/probes/e2e-toolkit.unit.test.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 e2e:charters 的 schema 检查足以证明 Story Charter 已被 runner 验证；实测可缺步骤与丢弃等待返回值，现用 runnerStepIds 覆盖校验与 no-discarded-wait-for-selector AST 零容忍规则机械拦截。"
}
```
