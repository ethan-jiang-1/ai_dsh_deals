---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-077：Host /deals-butler/snapshot 在已有表但解析失败时返回 DATA_EMPTY，且只留「没有可读数据/检查文件夹」，丢掉「缺少必需列」等真实原因

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-51 双投影/跨出口等价 + RE-31 差分：Host /deals-butler/snapshot DATA_EMPTY branch vs deals_scan reasons；用独立 repro repro-08-data-empty-reasons.ts 复现（exit 1）

## 症状

Host returns 200 {ok:false, code:'DATA_EMPTY', dataDir, message:'没有找到可读的生意数据；把包含 销售/ 表格的「生意管家」文件夹放到数据目录，或检查配置的数据目录。'} with keys [ok, code, dataDir, message] — no sources/unknowns/reason. deals_scan for the same dir says opportunities status=error reason='缺少必需列：客户、金额、阶段、预计签约日、已见决策人、已见预算口'.

预期：When 销售/商机表.csv exists but is skipped for missing required columns, the Host response should carry the skip reason (sources.skipped / unknowns / message) so the owner can fix the column, not claim the folder is missing data.

## 分诊与授权

- 严重级：P2 — On the owner home screen, a present-but-malformed 生意管家 data directory is indistinguishable from an empty/wrong folder; the actual fix ('商机表.csv 缺少必需列') only exists in the session tool deals_scan. Cross-exit diagnostic mismatch; medium confidence because DATA_EMPTY is a valid code for 'no readable data' per docs.
- 表面 / 边界：工具/Host/证据投影 / Host /deals-butler/snapshot DATA_EMPTY branch vs deals_scan reasons
- DSH 不变量：不适用（工具输出投影与证据路由的跨出口等价）
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/repro-08-data-empty-reasons.ts
# exit 1 = 缺陷复现
```

合同依据：
- docs/operations/OPERATIONS.md:127 (目录存在但没有任何可读业务表时 Host 返回 DATA_EMPTY)
- docs/design/EVIDENCE.md:82 (数据不全时回答已知什么、未知什么、需要谁补)
- docs/design/DATA-CONTRACT.md:40 (必需列缺失时整表记为跳过，而不是用空值凑数)

## 根因（假设 → 已证）

- packages/dsh-deals-butler/src/host/index.ts:103-114 — hasReadableData only inspects payload.*.sources.read; when it is false the early DATA_EMPTY response carries only code/message/dataDir and discards payload.sources/unknowns.

未验证边界：Only missing-required-columns fixture tested (not permission errors); the in-process resource path is the same as HTTP.

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同把同一事实的模型可见文本/元数据/证据路由对齐到同一 engine 来源；补跨出口等价断言，不要只补该例的字符串。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接/负控不回归；补永久守卫。

## 复现文件

- [repro-08-data-empty-reasons.ts](../../../tests/repro/BUG-077/repro-08-data-empty-reasons.ts)
- [lib.ts](../../../tests/repro/BUG-077/lib.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/host/index.ts",
    "tests/host/hunt-host-fixes.host.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-077\" tests/host/hunt-host-fixes.host.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-077"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-077\" tests/host/hunt-host-fixes.host.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/host/hunt-host-fixes.host.test.ts"
  }
}
```
