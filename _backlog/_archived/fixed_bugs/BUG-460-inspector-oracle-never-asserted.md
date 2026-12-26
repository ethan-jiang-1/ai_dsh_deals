---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-460：US-V8-10/16 的 Inspector oracle 从不被断言，不加 --inspector 也 PASS

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

对照 charter backend_state_oracle 实跑 US-V8-16（无 --inspector）→ PASS 且 inspector.json disabled

## 症状

US-V8-10 与 US-V8-16 的 charter `backend_state_oracle` 都明写需要 DSH 原生 Inspector 的采样结果（`inspector.json mounted==true && cordisSummary.hostFiberCount>0 && stallCount`），但不加 `--inspector` 时场景照样 PASS：`inspector.json` = `{"enabled":false,"mounted":false,"reason":"not requested"}`，receipt `run_meta.inspector_enabled=false`。而且 `--inspector` 真挂了但采样失败也只写 summary，不影响 PASS（`:1207-1210`）。charter 的 oracle 没有实际被断言。

## 复现

```sh
node probes/e2e/runner.ts --scenario US-V8-16 --out /tmp/deals-hunt-e2e-tooling/no-inspector
# → ✓ US-V8-16: PASS (1 steps, 60 reqs, 20919ms)
cat /tmp/deals-hunt-e2e-tooling/no-inspector/*/inspector.json
# → {"enabled":false,"mounted":false,"reason":"not requested"}
```

## 预期合同

charter `probes/e2e/charters.ts:479`（US-V8-16）、`:331-339`（US-V8-10）声明的 inspector oracle 必须由 step oracle 实际检查：未请求 `--inspector` 时应明确 skip（不满足 oracle 就 FAIL 或标记 unverified），`--inspector` 采样未达 `mounted/hostFiberCount/stallCount` 必须 FAIL。

## 根因（已证）

- `probes/e2e/charters.ts:479`
- `probes/e2e/runner.ts:1096-1128`（US-V8-16 step 无 inspector 断言）
- `probes/e2e/runner.ts:638-718`（US-V8-10 同缺）
- `probes/e2e/runner.ts:1207-1210,1238`

## 去重

无同题归档卡。


## 修法

charter 加 `requiresInspector`（US-V8-10/16）；session.ts 新增 `validateInspectorOracle` 校 enabled、mounted、hostFiberCount>0、stallCount 数值；runner 收集 inspectorSummary 后将其 errors 纳入 failureText/status，未请求 --inspector 或采样不足均 FAIL。

## 牵出的失败类

同机制再次发生｜mistakeClass: test-probe-flake-and-wait｜处置：L1 类修——charter 的 inspector oracle 变成结构化必检项，不再是描述文字。

## 修复判据

US-V8-16/10 不带 --inspector FAIL（INSPECTOR_NOT_REQUESTED），带 --inspector 且 mounted/hostFiberCount>0/stallCount 数值时 PASS；validateInspectorOracle 对 enabled=false/mounted=false/hostFiberCount=0/stallCount=null 各报错。

授权：用户 2026-12-27 /goal 直派（W1）

## 修复落地（2026-12-27）

验证：`--scenario US-V8-16 --inspector` PASS（1 step）；无 flag FAIL（INSPECTOR_NOT_REQUESTED/…）；`--scenario US-V8-10 --inspector` PASS；`--scenario all --inspector` 16 场景 15 PASS（US-V8-01 为既有 setLocale 潜伏问题，另记）；单测 17/17。

审查：通过 — interrogate-W1/2026-12-27（0 P0/0 P1；5 P2：4 已修、1 送 W4，记录见 bug-sweep 计划）

```json fix-evidence
{
  "changes": [
    "probes/e2e/charters.ts",
    "probes/e2e/session.ts",
    "probes/e2e/runner.ts",
    "tests/probes/e2e-toolkit.unit.test.ts"
  ],
  "red": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 1,
    "output": "✖ RE-61 Gate 03 Inspector oracle ...（validator 之前不存在）；实测 US-V8-16 无 --inspector 仍 PASS（inspector.json enabled:false），现在 FAIL(INSPECTOR_NOT_REQUESTED)"
  },
  "green": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/probes/e2e-toolkit.unit.test.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 charter 的 backend_state_oracle 文字要求 DSH Inspector 采样就等于 runner 会断言它；实测不带 --inspector 也 PASS、采样失败也不影响结果，已加 requiresInspector 标志 + validateInspectorOracle fail-closed。"
}
```
