---
status: 已修
severity: P2
opened: 2026-12-22
source: gate
---

# BUG-223：moduleSpecifiers 漏掉 import/* 注释 */("left-pad")：注释放在 import 与左括号之间时零外部依赖边界被绕过

> 严重级别：P2｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L5 门禁 mutation：在 risks.ts 写 import/* c */("left-pad")；moduleSpecifiers 返回 []，刷新 digest 后 verify exit 0

## 症状

checks/module-specifiers.ts:12-17 的 between 只允许出现在左括号之后；\bimport\s*\( 要求 import 后仅空白再 (。写成 import/* c */('left-pad') 时 moduleSpecifiers 返回 []，加入 risks.ts 并刷新 digest 后 node checks/verify.ts exit 0。对照：import(/* c */ 'left-pad')（注释在括号内）→ 红（BUG-087/145 修了）。checks/README.md:12 声称静态 import/export、side-effect import、字面量 dynamic import 与 require 的模块说明符扫描；零外部依赖是硬约束。

## 分诊与授权

- 严重级：P2 — 零外部 npm 包边界扫描被注释位置绕过。
- 表面 / 边界：checks module-specifiers / ③ 注册
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定（/tmp 副本）：

  node -e "import('./checks/module-specifiers.ts').then(m=>console.log(JSON.stringify(m.moduleSpecifiers(\"const x = import/* c */('left-pad')\"))))"
  # ACTUAL []
  在 packages/dsh-deals-butler/src/engine/risks.ts 追加同一句 + 刷新 digest → node checks/verify.ts exit 0

期望：exit 1「引用了未声明的外部模块：left-pad」。

## 根因（假设 → 已证）

checks/module-specifiers.ts:12-17,26 的 between 只在 literal 前、不在 import 与 ( 之间；同文件 \bimport\s*\( 不允许注释。

## 牵出的失败类

模块说明符扫描绕过第 4 次｜BUG-087/145 邻接｜处置：待用户决定修复。


## 修法

将动态 import/require 正则的 \s* 替换为 between（同时跳过块注释与行注释）。

## 修复判据

import/* comment */("left-pad") 与 require/* comment */('fs') 均被提取。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-223

```json fix-evidence
{
  "changes": [
    "checks/module-specifiers.ts",
    "tests/checks/gate-hardening.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern=\"BUG-223\" tests/checks/gate-hardening.contract.test.ts",
    "exit": 1,
    "output": "moduleSpecifiers missed import/* comment */(\"left-pad\") (Round 3 L5-3)"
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
