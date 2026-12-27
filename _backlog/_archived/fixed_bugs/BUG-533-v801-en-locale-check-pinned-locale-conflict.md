---
status: 已修
severity: P1
opened: 2026-12-27
source: toolchain
---

# BUG-533：US-V8-01 en-locale-check 与 locale overlay 固定偏好冲突：--scenario all 恒红，动态 locale 测试无效

> 严重级别：P1｜发现：2026-12-27｜状态：已修

## 抓法

实跑 --scenario all --inspector 15/16，US-V8-01 en-locale-check 失败；真实设置里选 English 也被 locale overlay 钉回 zh，去掉 overlay 后可切

## 症状

`node probes/e2e/runner.ts --scenario all --inspector` 在修前树上 **15/16 PASS**：US-V8-01 在 `en-locale-check` 失败（`isEnUi=false, hardcodedDisambig=true, urgentFocusWithCjk=3`）。该步骤调用 `session.setLocale('en')`，但 harness 给 scenario 的 locale 默认是 `zh`，`startScenarioServer` 会写 `--patch locale.preference: zh` 的 overlay 把偏好钉死；`setLocale` 又只在页面找 text 为 English/EN 的按钮（真实控件在 设置→通用设置→语言），找不到后写 localStorage 也不生效。于是这一步永远无法通过，`--scenario all` 恒红。

修前 hunt 跑过真实设置流程：在带 zh overlay 时，账号菜单→设置→通用设置→语言→English 后 `document.documentElement.lang` 仍 `zh-CN`；去掉 locale overlay 后同样的点击会切成 en。根因是「charter 要动态切 locale」与「harness 用 patch 钉死 locale.preference」冲突。

## 分诊与授权

- 严重级：P1 — US-V8-01 EN 检查与 `--scenario all` 恒红，不阻断产品主路径。
- 表面 / 边界：E2E 工具链 / ④ 真挂载（`probes/e2e` runner → locale overlay → en-locale-check）
- DSH 不变量：fail-loud；钉死 locale 的 run 不得要求运行期切换
- 触及面：none（只改 E2E runner/oracle，不改产品 locale 行为）
- 授权：自授权（P1/P2 修理型）

## 复现

复现状态：稳定 — 修前 US-V8-01 `en-locale-check` FAIL

```sh
# 修前 hunt
node probes/e2e/runner.ts --scenario US-V8-01
# ✗ US-V8-01: FAIL (Dual-track oracle failed at en-locale-check: isEnUi=false, hardcodedDisambig=true, urgentFocusWithCjk=3)
# runtime/e2e-runs/20261227-052830-us-v8-01 Status: FAILED
```

## 预期合同及出处

US-V8-01 charter 的 `en-locale-check` step 与 `user_visible_oracle`「EN locale 无中文泄漏」；`probes/e2e/session.ts` 的 locale overlay 把 `locale.preference` 写进 profile patch。钉死的 run 只能检查当前静态 locale，不能在同一 run 里要求切换。

## 根因

`runSingleScenario` 默认 `locale = options.localeOverride ?? charter.locale ?? 'zh'`，`startScenarioServer` 写 `--patch locale.preference: zh`；charter 又在同一次运行里调用 `session.setLocale('en')`。`setLocale` 的按钮查找找不到设置里的语言选择器，且即使点了也会被 patch 固定。这是工具链 / charter 的冲突，不是 DSH 产品 bug。

## 去重

W1 审查旁发现已记录（bug-sweep 计划「US-V8-01 仍是失败场景…57 之外」），但没有 BUG 卡；与已修 BUG-474–477（V9 stale charter）同类不同条。

## 修法

US-V8-01 的 EN 检查改成静态 locale oracle：默认 zh run 只检查 zh 渲染；`--scenario all` 另跑一次 `--locale en` 静态检查。`en-locale-check` 不再调用 `setLocale`。不拆 locale overlay，也不把动态切换做成独立 charter。

## 牵出的失败类

同机制第 1 次｜处置：类修。失败类是「E2E 在已钉死的 locale overlay 上要求运行期切换」。同组 BUG-514/515/516/517（同属 E2E 量具 fail-open / 恒红）。

## 修复判据

- US-V8-01 的 EN 检查改为独立 `--locale en` 静态运行，不再在同一 run 里既钉死又要求切换；
- `en-locale-check` 不再调用 `session.setLocale`；
- zh 静态 run 与 en 静态 run 各自 PASS；
- `--scenario all --inspector` 在本卡范围内不再因 locale 冲突恒红。若其他场景失败，不得写成 16/16。

授权：自授权（P1/P2 修理型）

去向：none

## 修复落地（2026-12-27）

审查：通过 — review-e2e1, 2026-12-27, BUG-514/515/516/517/533 interrogate；lead 复跑 e2e-toolkit 24/24 与 BUG 过滤 7/7 退出 0，并核对 US-V8-01 zh 20261227-115707 与 en 20261227-115730 收据 passed。P2：EN 运行仍可见残留中文 chrome，不阻塞本卡。

US-V8-01 改为静态 locale oracle，`--scenario all` 额外跑 `--locale en`。红：临时把 `setLocale('en')` 加回 `en-locale-check` 后，`node --test --test-name-pattern='BUG-51[4-7]|BUG-533' tests/probes/e2e-toolkit.unit.test.ts` exit 1，信号 `US-V8-01 must not call setLocale inside a locale-pinned run`。修前 hunt `runtime/e2e-runs/20261227-052830-us-v8-01` 也是 FAIL（en-locale-check）。绿：恢复后同一文件 24/24；`20261227-115707-us-v8-01` zh PASS；`20261227-115730-us-v8-01` en PASS（`lang=en, isEnUi=true, hardcodedDisambig=false`）。`--scenario all --inspector` 当前仍是 15/16：US-V8-13 `20261227-120005` FAIL（`matterAnchor=OPP-1101`），属本组范围外，不宣称 16/16。未跑 `pnpm check` / 安装 / 业务验收。

```json fix-evidence
{
  "changes": [
    "probes/e2e/runner.ts",
    "probes/e2e/session.ts",
    "tests/probes/e2e-toolkit.unit.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-51[4-7]|BUG-533' tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 1,
    "output": "injected setLocale: US-V8-01 must not call setLocale inside a locale-pinned run; true !== false. Pre-fix hunt 20261227-052830-us-v8-01 also FAILED at en-locale-check."
  },
  "green": {
    "command": "node --test tests/probes/e2e-toolkit.unit.test.ts",
    "exit": 0,
    "output": "24/24 pass; US-V8-01 zh 20261227-115707 PASS; US-V8-01 en 20261227-115730 PASS. --scenario all remains 15/16 because US-V8-13 20261227-120005 FAIL matterAnchor=OPP-1101."
  },
  "guard": {
    "path": "tests/probes/e2e-toolkit.unit.test.ts"
  },
  "mistakeClass": "test-probe-flake-and-wait",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设在 locale overlay 钉死的 run 里调用 setLocale 就能切到 EN；实测 overlay 会把偏好钉回 zh，en-locale-check 恒红。"
}
```
