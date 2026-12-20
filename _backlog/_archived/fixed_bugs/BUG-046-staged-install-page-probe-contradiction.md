---
status: 已修
severity: P2
opened: 2026-12-20
source: audit
---

# BUG-046：VERIFICATION 交付边界仍写「没有在 staged 安装上跑页面/模型探针」，与同文件 top「probe:dist 用 --url 真实页面探针通过」及 dist-smoke.ts 矛盾

> 严重级别：P2｜发现：2026-12-20｜状态：已修

## 抓法

audit 对照：docs/verification/VERIFICATION.md#交付边界与没有验证到的边界（L106）；同文件 #当前验证（L25、L27）；probes/dist-smoke.ts（L124 page-smoke --url）；跑 runtime/hunt/audit-docs-skills/repro-doc-drift.ts 的 AD-08 断言复现（同一事实的合同/实现/测试/文档对拍）

## 症状

L106 现在时：「目录包与 TGZ 均已在临时 profile 中 add、确认 dump-config 与 Web 启动，但没有在 staged 安装上跑页面/模型探针，也没有对外发布。」这与 L25 的 probe:dist 结论直接相反；`_dist/README.md` 也写 probe:dist 对 TGZ clean-profile 的真实页面渲染「有可复跑证据」。

预期：`probes/dist-smoke.ts` 明确用 staged TGZ 安装后启动 web，再 `spawnSync(node, ['probes/page-smoke.ts','--url',url])` 做真实页面探针；VERIFICATION L25 也写 TGZ clean-profile 安装 + Web 启动 + `--url` 真实页面探针通过。

## 分诊与授权

- 严重级：P2 — P2：把已验证的发布包页面面写成未验证，会让发布门禁结论自相矛盾，也可能让后续复制旧边界记录。
- 表面 / 边界：合同与文档审计 / docs/verification/VERIFICATION.md、_dist/README.md
- DSH 不变量：不适用
- 触及面：none（仅报告，未改产品源码/文档）
- 授权：只报不修。

## 复现

复现状态：稳定 — 在仓库根执行卡内「复现文件」的 repro-AD-08.ts（同目录 audit-repro-doc-drift.ts 为共享探针）：

```sh
node tests/repro/<本卡编号>/repro-AD-08.ts
# exit 1 = 缺陷复现（调用同目录 audit-repro-doc-drift.ts）
```

合同依据：docs/verification/VERIFICATION.md#交付边界与没有验证到的边界（L106）；同文件 #当前验证（L25、L27）；probes/dist-smoke.ts（L124 page-smoke --url）

## 根因（假设 → 已证）

- 已证：以上差异由 audit-repro-doc-drift.ts 的对应 AD-08 断言复跑；受影响文件：docs/verification/VERIFICATION.md、_dist/README.md。
- 备注：自证伪：原句可能指 probe:dist 加入之前的历史状态，但未标日期/版本，且同一文档当前段已宣布 probe:dist 通过。

## 牵出的失败类

同机制第 1 次｜处置：待用户授权后按类同步声明/实现/证据；本轮只报不修。

## 修法

按合同/实现单一事实源回改文档、skill、合同账或输出；若是实现缺口则补齐该出口并加跨出口断言，不能只改文案掩盖。

## 修复判据

- 复现命令 exit 0；以上「预期」成立，AD-08 对应的 DRIFT 行消失。
- 邻接：引用的现行合同/代码/测试仍一致；补永久守卫（文案审计或实现断言）。

## 复现文件

- [repro-AD-08.ts](../../../tests/repro/BUG-046/repro-AD-08.ts)
- [audit-repro-doc-drift.ts](../../../tests/repro/BUG-046/audit-repro-doc-drift.ts)


## 修复落地（2026-12-20）

审查：通过 — 2026-12-20 Lead 复核（红→绿命令复跑、邻接与负控、合同指纹更新、verify 通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "docs/verification/VERIFICATION.md",
    "tests/checks/hunt-doc-fixes.contract.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern \"BUG-046\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 1,
    "output": "not ok 1 - BUG-046"
  },
  "green": {
    "command": "node --test --test-name-pattern \"BUG-046\" tests/checks/hunt-doc-fixes.contract.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/checks/hunt-doc-fixes.contract.test.ts"
  }
}
```
