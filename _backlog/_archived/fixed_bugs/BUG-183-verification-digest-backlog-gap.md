---
status: 已修
severity: P2
opened: 2026-12-22
source: audit
---

# BUG-183：verification digest 未覆盖 _backlog 文本与 .gitignore

> 严重级别：P2｜发现：2026-12-22｜状态：已修

## 抓法

独立复核 2026-12-22：用 /tmp fixture 改 _backlog/bugs README/.gitignore，current-verification 仍 exit 0

## 症状

`checks/verification-current.ts` 的 `sourceDigest` 覆盖 docs/notes/.agents/根文档，但未覆盖 `_backlog/**` 文本与 `.gitignore`。独立复核用 `/tmp` 探针证明：改 `_backlog/bugs/*.md` 不会让 current-verification.json 过期，仍可由 `pnpm verify` 放过。docstring 写的是“everything except the record itself”，承诺过大。

## 分诊与授权

- 严重级：P2 — freshness 门存在未覆盖的文档/台账文本面，过期验证记录可不被提醒。
- 表面 / 边界：仓库门禁（`checks/verification-current.ts`）。
- DSH 不变量：当前验证应是单一事实源；源码/文档/台账变化必须使记录可证伪地过期。
- 触及面：`checks/verification-current.ts`、`tests/checks/verification-current.contract.test.ts`、`checks/README.md`
- 授权：用户 2026-12-22 直派「BUG按流程来修掉」；P2 及 freshness 门修复按任务授权。

## 复现

红线：在 digest 已匹配的树上修改 `_backlog/bugs/README.md` 或 `.gitignore`，`node checks/verification-current.ts` 仍 exit 0；只有 `activeBugs` 数量变化才会被 counts 抓到。

## 根因

`DIGEST_DIRS` 未包含 `_backlog`，`DIGEST_FILES` 未包含 `.gitignore`；没有针对该覆盖面的正反例。

## 修法

将 `_backlog` 的文本文件（md/json/yml/yaml/ts/txt）与根 `.gitignore` 纳入 sourceDigest；把 docstring 与 `checks/README.md` 口径改成准确覆盖；补单测：改 `_backlog` md 与 `.gitignore` 必须让记录过期。

## 牵出的失败类

freshness 门只覆盖代码与 docs，遗漏活跃 backlog 文本/忽略规则，导致台账变化仍可带旧验证。

## 修复判据

- 正例：改 `_backlog` 文本或 `.gitignore` 后 `verifyCurrentVerification` 报 sourceDigest 过期。
- 负例：只改 `docs/verification/current-verification.json` 自身（记录）不应改变 digest，避免循环依赖。
- 覆盖：当前源码 digest 更新后 `node checks/verify.ts` 绿。

## 修复落地

- **变更：** `checks/verification-current.ts` 将 `_backlog` 文本（md/json/yml/yaml/ts/txt）与根 `.gitignore` 纳入 `sourceDigest`；修复目录被文本过滤器误跳过的实现 bug；更新 `checks/README.md` 口径；单测覆盖 `_backlog`、`.gitignore` 与记录自身排除。
- **红：** 同卡组红命令 exit 1；本卡 `verifyCurrentVerification` 断言修改 `_backlog` / `.gitignore` 后仍不报 sourceDigest 过期（4 fail 中含本卡）。
- **绿：** 同命令 exit 0（4 pass）；`node checks/verification-current.ts` ok；`node checks/verify.ts` ok。
审查：通过 — 实现者自审 + 自动化单测与 freshness 实跑，2026-12-22；机械门禁修复，无公共行为变更。
- 未验证：伪造整个 sourceDigest/counts 的对抗性修改不在文件门禁威胁模型内（run summary 仍由执行者提供）。

去向：none

```json fix-evidence
{
  "changes": [
    "checks/verification-current.ts",
    "checks/README.md",
    "tests/checks/verification-current.contract.test.ts"
  ],
  "red": {
    "command": "node --test tests/checks/ledger-refresh-wiring.contract.test.ts tests/checks/verification-current.contract.test.ts tests/probes/dist-diagnostics.unit.test.ts",
    "exit": 1
  },
  "green": {
    "command": "node --test tests/checks/ledger-refresh-wiring.contract.test.ts tests/checks/verification-current.contract.test.ts tests/probes/dist-diagnostics.unit.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/verification-current.contract.test.ts"
  }
}
```
