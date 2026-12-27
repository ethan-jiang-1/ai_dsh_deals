---
status: 已修
severity: P1
opened: 2026-12-27
source: toolchain
---

# BUG-517：US-V8-01/12 对比度 oracle 零样本 fail-open，selector 改名后 0 checked 仍判 PASS

> 严重级别：P1｜发现：2026-12-27｜状态：已修

## 抓法

只读审计 runner.ts:252/937 的 ok 只看 low.length===0；session.auditContrast 对空 selector 静默 continue；repro 显示 0 checked → ok=true

## 症状

US-V8-01 的 `dark-mode-contrast` 与 US-V8-12 的对比度步骤是 fail-open：`ok: low.length === 0 && lightLow.length === 0` 只看「低对比数组为空」，没有要求采样数 > 0。`auditContrast` 对未命中 selector 静默跳过，selector 全部改名后 `lightChecked=0, darkChecked=0` 仍打印 all pass WCAG。

## 分诊与授权

- 严重级：P1 — 对比度门在空样本时失守。
- 表面 / 边界：E2E 工具链 / ④ 真挂载
- DSH 不变量：fail-loud
- 触及面：none
- 授权：自授权（P1/P2 修理型）

## 复现

复现状态：稳定 — hunt eval 零样本 oracle ok=true

```sh
node /tmp/deals-hunt2-e2e/contrast-empty-eval.ts
# lightChecked= 0 darkChecked= 0
# oracle ok = true
```

## 预期合同及出处

US-V8-01/12 charter 对比度 oracle；RE-61 反空心断言「存在性/空样本不能算通过」。

## 根因

runner ok 只查 low 数组空；auditContrast 对未命中 selector 静默跳过。后来又发现 `missingSelectors ?? []` 在调用方不传该字段时仍可洗绿。

## 去重

已修 BUG-488 修的是颜色 token；BUG-512/455 是 CJK oracle 空样本；无活跃卡。

## 修法

`evaluateContrastOracle` 在零样本、缺 scheme、缺 selector、或省略 missingSelectors 时 FAIL。删掉死 selector。auditContrast 对未采样 selector 写入 missingSelectors。

## 牵出的失败类

同机制第 1 次｜处置：类修。采集为空时门失守。同组 BUG-514/515。

## 修复判据

- 对比度 oracle 在 `lightItems.length === 0 || items.length === 0` 时必须 FAIL；
- 删掉 `.dbt-v8-focus-pill` 死 selector；
- 补「selector 不存在 → oracle 必须 FAIL」的负控。

授权：自授权（P1/P2 修理型）

去向：none

## 修复落地（2026-12-27）

审查：通过 — review-e2e1, 2026-12-27, BUG-514/515/516/517/533 interrogate；lead 复跑 e2e-toolkit 24/24 与 BUG 过滤 7/7 退出 0，并核对 US-V8-01 20261227-115707 与 US-V8-12 20261227-115956 收据 passed。P2：US-V8-12 仅要求 dark 样本，lightChecked=0 不阻塞本卡。

红：临时把对比度 oracle 改回 `missingSelectors ?? []` 且不检查零样本后，`node --test --test-name-pattern='BUG-51[4-7]|BUG-533' tests/probes/e2e-toolkit.unit.test.ts` exit 1，信号 `BUG-517 zero contrast samples must FAIL`。绿：恢复后同一文件 24/24；US-V8-01 `20261227-115707` PASS `lightChecked=22, darkChecked=22`；US-V8-12 `20261227-115956` PASS `lightChecked=0, darkChecked=10`（该步只要求 dark 样本）。未跑 `pnpm check`。

```json fix-evidence
{
  "changes": [
    "probes/e2e/session.ts",
    "probes/e2e/runner.ts",
    "tests/probes/e2e-toolkit.unit.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-51[4-7]|BUG-533' tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 1,
    "output": "injected fail-open: BUG-517 zero contrast samples must FAIL; true !== false"
  },
  "green": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 0,
    "output": "24/24 pass; US-V8-01 20261227-115707 PASS lightChecked=22 darkChecked=22; US-V8-12 20261227-115956 PASS darkChecked=10"
  },
  "guard": {
    "path": "tests/probes/e2e-toolkit.unit.test.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设低对比数组为空就等于对比度合格；实测 selector 全部未命中时 0 checked 仍 PASS。"
}
```
