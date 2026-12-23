---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-201：evidenceId 不含 verified：同一 id 在快照与 analyze 核验相反，待核实芯片被路由打开成已核验高亮

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L3 双投影：把快照 700 字截断摘录原样作为 analyze evidence 传回，同 evidenceId 在快照 verified:true、analyze verified:false；走 /deals-butler/evidence 看它以哪个为准

## 症状

evidenceId 只由 kind/file/locator/excerpt/sheet/row 派生，不含 verified。快照的 700 字截断摘录（verified:true）原样作为 analyze evidence 传回时（verified:false），两个出口的 evidenceId 相同但核验结论相反。host evidence route 先 findEvidenceById(snapshot) 再 findSessionEvidence → 打开的是快照的 verified:true，并允许做前缀高亮。用户点开 analyze 的「待核实」芯片看到「已核验 + 高亮」。EVIDENCE.md:44 明确 verified:false 的摘录即使以 … 结尾也不得做前缀试探。

## 分诊与授权

- 严重级：P1 — 未校验文字被标成已验证并高亮（证据可信度标签错误）。
- 表面 / 边界：engine evidenceId + host evidence route / ② 行为
- DSH 不变量：证据降级
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node --experimental-strip-types /tmp/lane3/repro-L3-1-evidence-id-collision.ts（lead 复跑 exit 1）：

  SAME evidenceId = ev_e7ecfeee6783e0538cd0 analyze.verified = false snapshot.verified = true
  evidence route status 200 verified true highlight {"start":71,"end":771}

期望：analyze 的 verified:false 摘录不得被当作已验证（按 :44 不得做前缀试探）；要么 id 不同（把 verified 纳入派生），要么路由优先解析会话证据。

## 根因（假设 → 已证）

evidence.ts:13-23 evidenceIdOf 不含 verified；host/index.ts:288-291 先 findEvidenceById(snapshot) 再 findSessionEvidence；evidence-view.ts:29-45 与 evidence.ts:254-273 仅当 evidence.verified===true 才 allowClippedPrefix（但命中的是快照那条 true）。

## 牵出的失败类

evidenceId 同 id 两结论，第 1 次｜BUG-176 邻接（不同问题）｜处置：待用户决定修复。


## 修法

保持 evidenceIdOf 为坐标派生（不破坏源文件删除后返回 EVIDENCE_SOURCE_UNAVAILABLE 的契约），在 /deals-butler/evidence 路由禁止快照截断副本把 session 中 verified:false 的 analyze 证据洗白成 verified:true。

## 修复判据

analyze verified:false 的截断摘录经路由读取时返回 verified:false 且无 highlight。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-201

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/host/index.ts",
    "tests/tools/evidence-route-verified.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/evidence-route-verified.contract.test.ts",
    "exit": 1,
    "output": "XFAIL BUG-201: analyze verified:false 芯片经路由命中快照副本后变成 verified:true"
  },
  "green": {
    "command": "node --test tests/tools/evidence-route-verified.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/evidence-route-verified.contract.test.ts"
  }
}
```
