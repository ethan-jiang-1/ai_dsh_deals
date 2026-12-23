---
status: 已修
severity: P2
opened: 2026-12-22
source: gate
---

# BUG-222：verification sourceDigest 在任意深度静默跳过名为 lib 的目录：src/lib/extra-source.ts 新增不改变 digest，verify 仍绿

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L5 门禁 mutation（/tmp 副本）：新建 packages/.../src/lib/extra-source.ts，digest 前后相同；verify exit 0，无需刷新 digest

## 症状

checks/verification-current.ts 的 SKIPPED_DIRS 含 'lib'，且 collectFiles 在任意深度遇到名为 lib 的目录就 continue。新建 packages/dsh-deals-butler/src/lib/extra-source.ts 后，computeVerificationSourceDigest 前后输出相同（SAME），node checks/verify.ts exit 0 无需刷新记录。checks/README.md:14 docstring 声称 sourceDigest 覆盖当前源码/测试/门禁/探针/配置/文档/notes/skills/_backlog 文本/.gitignore，仅排除记录自身。

## 分诊与授权

- 严重级：P2 — 过期验证记录可因新源码目录名 lib 而无人提醒。
- 表面 / 边界：checks verification-current / ③ 注册
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定（/tmp 副本）。新建 packages/dsh-deals-butler/src/lib/extra-source.ts：

  B=$(node checks/verification-current.ts --print); A=$(node checks/verification-current.ts --print); test "$B" = "$A" && echo SAME
  # ACTUAL SAME（digest 未变）
  node checks/verify.ts   # ACTUAL exit 0

期望：digest 改变/旧记录被拒（红）。

## 根因（假设 → 已证）

checks/verification-current.ts:25 SKIPPED_DIRS 与 :39 的任意深度跳过。BUG-183 只扩了 _backlog 与 .gitignore，无嵌套跳过名。

## 牵出的失败类

sourceDigest 覆盖漏洞第 2 次｜BUG-183 邻接｜处置：待用户决定修复。


## 修法

从全局 SKIPPED_DIRS 移除 lib，改为仅跳过 GENERATED_LIB_RE（packages/*/lib、probes/*/lib、根 lib）。

## 修复判据

packages/*/lib 仍被忽略，packages/*/src/lib/extra-source.ts 新增会改变 sourceDigest。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-222

```json fix-evidence
{
  "changes": [
    "checks/verification-current.ts",
    "tests/checks/gate-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-222\" tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "src/lib/extra-source.ts skipped by sourceDigest (Round 3 L5-2)"
  },
  "green": {
    "command": "node --test tests/checks/gate-hardening.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/gate-hardening.contract.test.ts"
  }
}
```
