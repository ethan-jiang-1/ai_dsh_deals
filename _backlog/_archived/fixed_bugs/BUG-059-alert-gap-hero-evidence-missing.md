---
status: 已修
severity: P2
opened: 2026-12-20
source: contract
---

# BUG-059：首页 gap-hero 警报的「看证据」漏掉 primaryAction 指向的缺口商机行证据：抽屉只找到 5/6 个 evidenceId，focusEvidenceId 不在任何组内

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-51 双投影/状态机 + RE-31 差分：用 React hook 运行时/SSR 挂载客户端组件，复现 repro-alert-evidence-missing.ts（exit 1 = 复现）；同事实 engine 输出为 oracle

## 症状

demo snapshot 的 gap-hero-danger 警报 evidenceIds 有 6 个，其中 ev_a5118f9c8d7854c5918d 是 overview.gapCoverage.deals[OPP-1102].evidence（tableEvidence columns 含「还差什么」，excerpt 不同 → evidenceId 不同），并且正是 alert.primaryAction.evidenceId。客户端 handleOpenAlertEvidence → findEvidenceGroupsForIds 只枚举 figureEvidence / collections / health.opportunities[].risks[].evidence / deal.evidence / quotes.evidence，没有枚举 overview.gapCoverage.deals[].evidence（也没有 weekOverWeek.changes[].evidence），于是抽屉只显示 4 个风险组 5 个 evidenceId；focusEvidenceId 不在组内，不会自动展开主证据。host 的 findEvidenceById 反而能在同一 snapshot 里找到该 ID（只差客户端这一个投影）。

预期：「看证据」打开的抽屉应覆盖警报 evidenceIds 的全部证据（或至少 primaryAction.evidenceId），并按 focusEvidenceId 展开主证据。现在主证据静默缺失、自动展开落空，用户无法从警报看到指向的那行缺口商机。

## 分诊与授权

- 严重级：P2 — 首页最危险缺口的「看证据」主证据静默缺失（6 个证据只显示 5 个，focusEvidenceId 不在组内），用户无法从警报打开它指向的商机行证据。
- 表面 / 边界：客户端面板 / 首页三问交互状态 / ③ 行为（React 组件/状态机脚本）
- DSH 不变量：不适用（本轮是 UI 状态与渲染投影）
- 触及面：none（仅报告，未改产品源码）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/repro-alert-evidence-missing.ts
# exit 1 = 缺陷复现
```

合同依据：
- docs/design/EVIDENCE.md#打开原文 — 首页快照为每条证据附加稳定 evidenceId；/deals-butler/evidence 按当前 dataDir 重算同一份首页快照，在当前证据集里解析该 ID；toolview 仅在 evidenceRouteCompatible 时打开 sidebarRight.openContent。
- docs/design/ARCHITECTURE.md#同一事实一个-owner — 同一条事实只在一个 engine helper 里推导；新出口复用或加跨出口等价断言
- docs/verification/VERIFICATION.md:69-72 — 首页证据抽屉可原地打开文档全文、表格原行或快照条目；evidenceId 与 toolview/presentationMeta 复用 evidenceIdOf

## 根因（假设 → 已证）

- packages/dsh-deals-butler/src/client/index.ts:632-658 — findEvidenceGroupsForIds 手工枚举证据来源，漏掉 overview.gapCoverage.deals[].evidence 与 overview.weekOverWeek.changes[].evidence
- packages/dsh-deals-butler/src/client/index.ts:790-800 — handleOpenAlertEvidence 用这份不完整的分组结果 + alert.primaryAction.evidenceId 作为 focusEvidenceId 打开抽屉
- packages/dsh-deals-butler/src/engine/home.ts:86-97, 195 — gapDealsJoined.evidenceIds 把 overview gap evidence（带「还差什么」列的 excerpt，列集不同于 health 的 evidence）放进警报 evidenceIds，并作为 primaryAction.evidenceId；两个出口的 evidenceId 不同
- packages/dsh-deals-butler/src/engine/evidence.ts:13-23 — evidenceIdOf 含 excerpt，所以同一 CSV 行用不同 columns 生成的 tableEvidence 是两个 ID（overview 的 gap 行 vs health 的 deal 行）

自证伪：
- 在 demo snapshot（asOf 2026-12-18）上枚举全部 alert.evidenceIds 与客户端允许的五类来源逐项比对：只有 gap-hero-danger 的 ev_a511... 不匹配（脚本输出 missing）。
- 确认 host 端可用：findEvidenceById(snapshot, 'ev_a511...') 能命中 overview.gapCoverage.deals[].evidence；因此不是数据缺失，而是客户端 second projection 漏项。
- 确认不是渲染/焦点偶发：用 hook 运行时实际点击 AlertStrip 的 dbt-alert-btn-gap-hero-danger，读取 HomeView 的 drawer 状态，groups 中没有该 ID、focus 不在其中。
- 确认不是 BUG-004（省略号摘录）或 BUG-017（来源 allowlist）同类；本条是纯客户端证据 ID 查找遗漏。

未验证边界：未在真实 harness 页面点击该警报验证 DOM；但点击后读取到的 drawer.groups/focusEvidenceId 是同一份 HomeView 状态，关闭路径也一致。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补永久守卫；本轮只报不修。

## 修法

按合同与同一事实 owner 修该状态/投影（例如复用 engine 输入边界或同一 evidence 源），并用状态机回归覆盖刷新、同 id 输入变化、往返编辑等相邻情形。

## 修复判据

- 复现命令 exit 0；以上预期成立。
- 邻接与负控不回归；补永久守卫（见修法）。

## 复现文件

- [repro-alert-evidence-missing.ts](../../../tests/repro/BUG-059/repro-alert-evidence-missing.ts)
- [harness.ts](../../../tests/repro/BUG-059/harness.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（先 build client，再红→绿复跑；全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/hunt-client-fixes.client.test.ts",
    "tests/helpers/client-hooks.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-059\" tests/client/hunt-client-fixes.client.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-059"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-059\" tests/client/hunt-client-fixes.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/hunt-client-fixes.client.test.ts"
  }
}
```
