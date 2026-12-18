---
status: 已修
severity: P1
opened: 2026-12-18
source: contract
---

# BUG-003：周快照取重复商机ID的最后一行，制造虚假的周环比与 Pipeline 虚高

> 严重级别：P1｜发现：2026-12-18｜状态：已修

## 抓法

重复商机 ID 夹具：对比 runOverview/runHealth（首行）与 captureSnapshot（末行），再用该快照跑周环比/Pipeline 虚高。

## 症状

商机表有重复 `商机ID` 时，overview/health 按合同只取第一行；`deals_snapshot` 却把最后一行写进每周快照。例：第二行 `OPP-1` 金额 1,000,000/方案报价，第三行重复 `OPP-1` 金额 9,000,000/商务谈判，`captureSnapshot` 写出 `{"amountCents":900000000,"stage":"商务谈判"}`。随后同一份数据：

- `deals_overview` 的 `weekOverWeek` 出现从 9,000,000 → 1,000,000 的虚假变化；
- `deals_health` 的 `pipelineInflation` 可为 `已发现`，健康度变危险。

`docs/design/DATA-CONTRACT.md:113` 规定重复商机/报价 ID 只取第一行，重复行不参与金额、风险或报价计算；`:171` 规定 `deals_snapshot` 只写 `快照/` 本地基线。

## 分诊与授权

- 严重级：P1 — 唯一写入工具把错误行写成审计基线，后续周环比和风险会由这份假基线推出。
- 表面 / 边界：engine/snapshot（`captureSnapshot`） + 唯一写入工具 / ② 行为
- DSH 不变量：fail-loud / model-visible ⟺ logged（写出的快照必须是读路径采用的那份事实）
- 触及面：现有合同写明的重复 ID 行为与快照内容
- 授权：用户 2026-12-18 直接指令按计划修复全部 24 个 bug；P1/P2 修复按本次任务范围执行

## 复现

复现状态：稳定 — 临时数据脚本

```sh
node /tmp/engine-core-probe/dup-capture.ts
node /tmp/host-tools-dup-pipeline.ts
```

边界：引擎与快照写路径。`dup-capture` 的观测包含：`capture result: {"status":"written",...}`、快照文件 `OPP-1` 为 `900000000`，而 `overview highConfidenceCents: 0` 且 `weekOverWeek` 出现伪造的 `from 900000000 → to 100000000`；`host-tools-dup-pipeline` 用 demo 副本追加重复 `OPP-1102` 后得到 `pipelineInflation` `已发现`。

## 根因（已证）

`captureSnapshot` 在遍历商机行时直接 `entries[id] = { ... }`，没有使用 overview/health/quote 共用的 `dedupeById`；后出现的重复行覆盖先出现的行。

## 牵出的失败类

同一机制第 1 次：读路径已集中做「首行优先 + 未知」的规范化，写快照路径却另起一套未去重循环，导致同一张表在两个出口有不同事实。

## 修法（初步）

快照写入复用 `dedupeById`（保留第一行），并像其他工具一样在返回或跳过清单中报告重复 ID；加读-写一致性回归。

## 修复判据

`deals_snapshot` 捕获同一商机ID重复行时，快照条目取首行金额/阶段，后续重复行进入 `skipped` 并说明保留首行；不重复的快照和空快照语义不变。

## 修复落地（2026-12-18）

快照捕获先用 `dedupeById` 按首行去重，再过滤坏金额；重复行写进 `skipped`。

红：同一测试命令在原始 HEAD 02361b3 的临时 worktree 退出 1；绿：本树同命令退出 0。

审查：通过 — lead / 2026-12-18 / 自审 diff、红绿同一命令与永久守卫

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/engine/snapshot.ts",
    "docs/design/DATA-CONTRACT.md",
    "tests/engine/bugfix.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-003' tests/engine/bugfix.contract.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-003' tests/engine/bugfix.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/engine/bugfix.contract.test.ts"
  },
  "baseline": "02361b3"
}
```
