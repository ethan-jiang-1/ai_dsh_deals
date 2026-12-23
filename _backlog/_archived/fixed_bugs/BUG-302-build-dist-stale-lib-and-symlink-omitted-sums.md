---
status: 已修
severity: P1
opened: 2026-12-23
source: toolchain
---

# BUG-302：build-plugin不清旧lib/且build-dist打包软链却从SHA256SUMS漏掉

> 严重级别：P1｜发现：2026-12-23｜状态：已修
去向：none
## 抓法

第4轮 Lane G（RE-51 Ch.05 构建产物一致性自测，纯 /tmp 临时仓副本）

## 症状
1) 删除 `src/host/` 临时文件后重跑 `build-plugin`，`lib/host/stale-temp-probe.js` 仍残留并被打入发布 TGZ；
2) `presets/` 中含指向仓外的符号链接时，`build-dist` 把软链打进了 TGZ，却在生成 `SHA256SUMS` 时静默跳过它。

## 分诊与授权
- 严重级：P1 — 发布包与当前源码漂移且校验和清单漏掉包内软链条目
- 表面 / 边界：工具链（`tools/build-plugin.ts:53-64,239-243`、`tools/build-dist.ts:81-87,119-125`） / ② 行为
- DSH 不变量：fail-loud / 构建可复现
- 触及面：打包与发布工具链
- 授权：自授权（P1 修理型；本轮仅报不修）

## 复现
复现状态：稳定 — `node /tmp/round4-lane-g/probe-3-4-build-bugs.ts`（用例 `3b`, `3c`）
边界：`tools/build-plugin.ts`、`tools/build-dist.ts` — 实际输出：
```text
=== 3b: build AFTER deleting temp host file === exit= 0 STALE lib STILL exists?: true
TGZ contains stale-temp-probe.js?: true
=== 3c: build-dist with symlink in presets/ === exit= 0
TGZ contains leaked-link.md?: true
SHA256SUMS contains leaked-link.md?: false
TGZ entry: lrwxr-xr-x  0 bowhead staff       0 Dec 23 08:45 package/presets/leaked-link.md -> /private/var/folders/0_/.../outside-secret.md
```

## 根因（假设 → 已证）
`build-plugin.ts` 只清理 `lib/client/*.js`，未清理 `lib/host|engine|tools`；`build-dist.ts` 用 `cpSync` 保留软链，而 `walk()` 仅 `entry.isFile()` 才写入 `SHA256SUMS`。

## 牵出的失败类
构建残留与软链校验盲区（邻接 BUG-091）｜处置：本轮仅建卡。

## 修法

Added cleanGeneratedLibDirs() in tools/build-plugin.ts to safely remove stale *.js/*.js.map/*.d.ts/*.d.ts.map artifacts and empty directories under lib/host, lib/engine, and lib/tools before running tsc (refusing symlinked lib or subdir paths and strictly bounded to LIB_DIR). Hardened tools/build-dist.ts walk() and copyPackage() to fail loud on symlinks and non-regular file types using lstatSync(), validating staged files before creating the TGZ and reusing that exact list for SHA256SUMS.

## 修复判据

- stale *.js/*.d.ts files and empty directories in lib/host, lib/engine, and lib/tools are removed before tsc runs without touching files outside lib/
- build-dist fails loud on symlinked package entries before creating the TGZ so TGZ entries and SHA256SUMS cannot diverge

## 修复落地（2026-12-23）

审查：通过 — Independent Diff Reviewer / 2026-12-23 / Round 4 batch（PASS WITH FINDINGS；6 项审阅精修项已全部落地并复跑绿灯）

```json fix-evidence
{
  "changes": [
    "tools/build-plugin.ts",
    "tools/build-dist.ts",
    "tests/tools/bugfix.tooling.test.ts"
  ],
  "red": {
    "command": "node --test tests/tools/dual-guard-and-overlay-cli.tooling.test.ts tests/tools/default-model-inherit.tooling.test.ts tests/tools/bugfix.tooling.test.ts tests/tools/test-runner-budget.tooling.test.ts tests/tools/harness-inherit-policy.tooling.test.ts tests/tools/harness.test.ts",
    "exit": 1,
    "output": "✖ BUG-302: build-plugin cleans stale files/empty dirs in lib/host|engine|tools before tsc runs — stale lib/host/*.js must be removed (true !== false)\n✖ BUG-302: build-dist rejects symlinks during staging/walking instead of omitting them from SHA256SUMS — actual: 0, operator: notStrictEqual"
  },
  "green": {
    "command": "node --test tests/tools/dual-guard-and-overlay-cli.tooling.test.ts tests/tools/default-model-inherit.tooling.test.ts tests/tools/bugfix.tooling.test.ts tests/tools/test-runner-budget.tooling.test.ts tests/tools/harness-inherit-policy.tooling.test.ts tests/tools/harness.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/tools/bugfix.tooling.test.ts"
  }
}
```
