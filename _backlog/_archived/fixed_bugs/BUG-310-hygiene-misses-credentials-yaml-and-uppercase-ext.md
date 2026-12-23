---
status: 已修
severity: P1
opened: 2026-12-23
source: gate
---

# BUG-310：hygiene.ts漏检.credentials.yaml、.js.map及大写.PEM/.LOG/.TGZ

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane G（RE-51 Ch.05 tracked hygiene 元变异探针，纯 /tmp git 仓）

## 症状
强制跟踪 `.credentials.yaml`、`inherited-model.patch.yml`、`lib/x.js.map`、`SECRET.PEM`、`APP.LOG`、`OUT.TGZ` 时，`checks/hygiene.ts` 均返回 `problems: []`。

## 分诊与授权
- 严重级：P1 — 凭据文件与日志/产物防误提交守卫存在大小写与文件名盲区
- 表面 / 边界：门禁（`checks/hygiene.ts:5-13`） / ② 门禁
- DSH 不变量：fail-closed / 凭据零提交
- 触及面：门禁合同（邻接 BUG-225）
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-g/probe-5-checks.ts`（用例 `5f`）
边界：`checks/hygiene.ts:5-13` — 实际输出：
```text
=== 5f: hygiene.ts tracked .credentials.yaml / .PEM / .LOG / .TGZ / .js.map ===
{"skipped":false,"problems":[],"tracked":5}
```

## 根因（假设 → 已证）
`TRACKED_FORBIDDEN` 遗漏 `.credentials.yaml`、`inherited-model.patch.yml`、`lib/**/*.js.map` 且扩展名匹配区分大小写。

## 牵出的失败类
敏感文件黑名单漏大小写与新凭据文件名（邻接 BUG-225）｜处置：本轮仅建卡。

## 修法

Updated TRACKED_FORBIDDEN in checks/hygiene.ts to forbid .credentials.ya?ml and inherited-model.patch.ya?ml, include .map files under lib/, and apply case-insensitive matching (/i) for .env, credential/model files, sensitive extensions (.pem/.log/.tgz/.key/.tsbuildinfo/.cpuprofile/.heapprofile), and lib/ artifacts.

## 修复判据

- Rejects .credentials.yaml, inherited-model.patch.yml, lib/x.js.map, packages/*/lib/*.map
- Rejects uppercase extensions SECRET.PEM, APP.LOG, OUT.TGZ, PRIVATE.KEY, .ENV.LOCAL
- Real repo tracked files remain clean (0 problems)

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "checks/hygiene.ts"
  ],
  "red": {
    "command": "node --test tests/checks/test-architecture.contract.test.ts tests/checks/module-specifiers.test.ts tests/checks/backlog.test.ts tests/checks/contract-map.contract.test.ts tests/checks/agent-notes.test.ts tests/checks/hygiene.test.ts tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "BUG-310: expected hygiene to reject .credentials.yaml, got: []"
  },
  "green": {
    "command": "node --test tests/checks/test-architecture.contract.test.ts tests/checks/module-specifiers.test.ts tests/checks/backlog.test.ts tests/checks/contract-map.contract.test.ts tests/checks/agent-notes.test.ts tests/checks/hygiene.test.ts tests/checks/gate-hardening.contract.test.ts tests/checks/package-manifest.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/hygiene.test.ts"
  }
}
```
