---
status: 已修
severity: P2
opened: 2026-12-20
source: gate
---

# BUG-087：module-specifiers 正则漏掉带注释的字面量动态 import：加 `import(/* … */ "node:child_process")` 后 verify 仍绿

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

RE-31 变异式反审 + RE-51 Runner 元验证：在临时副本里故意违反门禁/合同，跑真实 verify/backlog:verify/CLI；复现脚本 10-module-specifier-comment-import.ts（exit 1 = 门禁没拒绝）

## 症状

给 src/engine/risks.ts 追加 `return import(/* literal but annotated */ "node:child_process")` 合法 TS → moduleSpecifiers() 不含 child_process（输出 []），verify exit 0。正则要求 import\s*\(\s*['"]，中间插注释即不匹配；注释里的字面量形式会被 TS/打包器保留并真实执行。

预期：bundle 源码里的字面量动态 import（不论是否带注释/换行）都应被判为外部模块依赖（或至少被扫出）；verify 应红。

## 分诊与授权

- 严重级：P2 — P2 — 依赖边界门（运行时不依赖外部包）可以被一个正常的注释（构建器常用 /* webpackChunkName */）绕过；该 import 会进入 lib 并被 DSH 加载。
- 表面 / 边界：工具链 / 门禁与发布工具 / ④ 临时副本上的真门禁命令（keyless）
- DSH 不变量：不适用（仓库门禁形状）
- 触及面：none（仅报告，未改产品源码/门禁）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行：

```sh
node tests/repro/<本卡编号>/10-module-specifier-comment-import.ts
# exit 1 = 缺陷复现（临时副本，不改真实仓库）
```

合同依据：AGENTS.md:20（技术硬约束 4：运行时不依赖外部 npm 包；Host 只用 Node 内置/相对导入）；checks/README.md:12（静态 import/export、side-effect import、字面量 dynamic import 与 require 扫描）；checks/module-specifiers.ts:10-16

## 根因（假设 → 已证）

checks/module-specifiers.ts:10-16（三段正则，无词法分析；不处理 import 与字符串中间的注释）

与 BUG-025 的工具可见性无关。文本扫描自述 not AST；建议用 TypeScript AST（仓库已有 typescript devDep）或先剥注释再匹配。

未验证边界：未运行带该 import 的 bundle；只验证静态门漏检。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类修并补门禁负控；本轮只报不修。

## 修法

把「故意违规应被拒绝」的变异固化成 gate-negative 反例；修门禁时用真实入口/解析后的语义，不用字符串存在性。

## 修复判据

- 复现命令 exit 0（即变异被门禁拒绝）；以上预期成立。
- 正常仓库仍通过 pnpm check；补永久 gate-negative 反例。

## 复现文件

- [10-module-specifier-comment-import.ts](../../../tests/repro/BUG-087/10-module-specifier-comment-import.ts)
- [repro-common.ts](../../../tests/repro/BUG-087/repro-common.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（原 repro 红→绿复跑、邻接/负控与全量测试通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "checks/module-specifiers.ts"
  ],
  "red": {
    "command": "node tests/repro/BUG-087/10-module-specifier-comment-import.ts",
    "exit": 1,
    "output": "bug reproduced"
  },
  "green": {
    "command": "node tests/repro/BUG-087/10-module-specifier-comment-import.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/repro/BUG-087/10-module-specifier-comment-import.ts"
  }
}
```
