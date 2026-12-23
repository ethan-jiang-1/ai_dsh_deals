---
status: 已修
severity: P1
opened: 2026-12-23
source: toolchain
---

# BUG-301：default-model-inherit未拦pkgName路径穿越与目标凭据软链

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane G（RE-51 Ch.05 工具链隔离与软链对抗自测，全在 /tmp 临时目录）

## 症状
1) `discoverExternalProviderPlugin` 将 `dsh.profile.bundles` / `dependencies` 中未校验的 `pkgName`（如 `../../../../escaped-pkg`）直接拼进 `join(profileDir, 'node_modules', pkgName)`；
2) `syncCredentialsReadOnly` 读目标 `.credentials.yaml` 未查 `isSymbolicLink()`，会把软链指向的外部密钥合并进目标凭据文件；
3) 外部插件 `lib/index.js` 为软链时被跳过未拷贝，却仍返回不存在的目标入口路径。

## 分诊与授权
- 严重级：P1 — 凭据继承工具存在路径穿越与软链读外部密钥风险
- 表面 / 边界：工具链（`tools/default-model-inherit.ts:218-246, 276, 412`） / ② 行为
- DSH 不变量：fail-loud / 隔离边界硬约束 6
- 触及面：安全工具链
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-g/probe-2-harness.ts`（用例 `2c-2`, `2c-3`, `2c-5`，纯 `/tmp` 临时目录）
边界：`tools/default-model-inherit.ts:218-246, 276, 412` — 实际输出：
```text
=== 2c-5: traversal pkgName in bundles === { provider: 'escaped', model: 'm1', providerPlugin: '../../../../escaped-pkg', syncedRefCount: 0, syncedRecordCount: 0 }
=== 2c-2: symlinked target .credentials.yaml ===
  EXTERNAL_SECRET: sk-external-exfil
=== 2c-3: external provider symlinked lib/index.js ===
staged lib/index.js exists?: false
```

## 根因（假设 → 已证）
仅校验了 `entryId` 未校验 `pkgName` 包含性；读取目标凭据文件缺 `lstat` 软链守卫；拷贝跳过软链后未校验目标入口存在。

## 牵出的失败类
隔离工具链软链与包名穿越缺口（邻接 BUG-024/066/084）｜处置：本轮仅建卡。

## 修法

Added assertSafePackageName() and resolved node_modules containment checks in discoverExternalProviderPlugin(); added lstatSync() symlink and non-file refusal before reading/writing target .credentials.yaml in syncCredentialsReadOnly(); added post-copy lstatSync() verification that the staged host entry exists as a regular non-symlink file in stageExternalProviderHostOnly() with stageDir cleanup on error.

## 修复判据

- path traversal and invalid pkgName forms (../, absolute path, backslash, NUL, unscoped slash, @scope/.., ..) throw loudly
- symlinked target .credentials.yaml is refused loudly without reading or writing external secrets
- external provider with symlinked lib/index.js fails loudly and removes the partial staging directory

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "tools/default-model-inherit.ts",
    "tests/tools/default-model-inherit.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/dual-guard-and-overlay-cli.tooling.test.ts tests/tools/default-model-inherit.tooling.test.ts tests/tools/bugfix.tooling.test.ts tests/tools/test-runner-budget.tooling.test.ts tests/tools/harness-inherit-policy.tooling.test.ts tests/tools/harness.test.ts",
    "exit": 1,
    "output": "✖ BUG-301: rejects traversal/invalid pkgName, symlinked target credentials, and symlinked external provider entry\nAssertionError [ERR_ASSERTION]: Missing expected exception: expected pkgName \"../../../../escaped-pkg\" to be rejected loudly"
  },
  "green": {
    "command": "node --test tests/tools/dual-guard-and-overlay-cli.tooling.test.ts tests/tools/default-model-inherit.tooling.test.ts tests/tools/bugfix.tooling.test.ts tests/tools/test-runner-budget.tooling.test.ts tests/tools/harness-inherit-policy.tooling.test.ts tests/tools/harness.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/default-model-inherit.tooling.test.ts"
  }
}
```
