---
status: 已修
severity: P1
opened: 2026-12-23
source: gate
---

# BUG-307：verify preset黑名单漏dsh-tool-exec，exports对象不校验存在性

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane G（RE-51 Ch.05 preset 与 manifest 门禁元变异探针）

## 症状
1) 只读 preset 门禁黑名单正则漏掉了 `@deepseek-ai/dsh-tool-exec`、`tool-code`、`cua_run_code` 等执行插件（0 报错）；
2) `package.json` 的 `exports` 采用条件导出对象形式（如 `{ ".": { "import": "./lib/nonexistent.js" } }`）时门禁跳过存在性校验。

## 分诊与授权
- 严重级：P1 — 只读 preset 硬边界与包导出可解析性守卫均存在绕过口（邻接 BUG-085/235）
- 表面 / 边界：门禁（`checks/verify.ts:217-220, 260-268`） / ② 门禁
- DSH 不变量：fail-closed / 只读边界
- 触及面：门禁合同
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-g/verify-clean.ts`
边界：`checks/verify.ts:217-220, 260-268` — 实际输出中 `validateBundlePatches` 与 `checkManifest` 均产生 0 条问题（唯一报错来自上一用例残留的无关卡 `BUG-246`）。

## 根因（假设 → 已证）
`disallowed` 正则仅列举 `tool-shell|bash|write-file|edit-file|apply-patch`；`exports` 循环仅在 `typeof target === 'string'` 时检查文件存在。

## 牵出的失败类
门禁黑名单不完整 + 对象分支静默跳过（邻接 BUG-085/235）｜处置：本轮仅建卡。

## 修法

Expanded preset disallowed plugin regex in checks/verify.ts to match tool-exec, tool-code, and cua[_-]run[_-]code against both id and name, and replaced shallow string-only exports checking in checkManifest() with recursive validateExportTarget() enforcing package-root containment and existence across conditional export objects and arrays.

## 修复判据

- Preset rejects @deepseek-ai/dsh-tool-exec, tool-code, and cua_run_code
- Conditional exports objects and arrays are recursively validated for existence and package-root containment
- Real bundle preset and package.json pass with 0 new warnings

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "checks/verify.ts"
  ],
  "red": {
    "command": "node --test tests/checks/test-architecture.contract.test.ts tests/checks/module-specifiers.test.ts tests/checks/backlog.test.ts tests/checks/contract-map.contract.test.ts tests/checks/agent-notes.test.ts tests/checks/hygiene.test.ts tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "BUG-307: verify output did not match /dsh-tool-exec/"
  },
  "green": {
    "command": "node --test tests/checks/test-architecture.contract.test.ts tests/checks/module-specifiers.test.ts tests/checks/backlog.test.ts tests/checks/contract-map.contract.test.ts tests/checks/agent-notes.test.ts tests/checks/hygiene.test.ts tests/checks/gate-hardening.contract.test.ts tests/checks/package-manifest.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-hardening.contract.test.ts"
  }
}
```
