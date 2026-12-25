---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-364：「展开联审卷宗 →」props.inspect() 实际打开内置 trajectory 而非 deals-session-desk（DSH view 注册顺序抢占）

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane G（DSH 运行版源码 × 合同对拍）：读 DSH inspectionTarget 的 views.entries().find 与 trajectory 同步 boot 注册；等价模拟 inspectCall 得 opens: trajectory

## 症状

「展开联审卷宗 →」调 `props.inspect()` 实际打开的是内置 `trajectory` 视图，不是 `deals-session-desk`：DSH 0.3.0-rc.4 的 `inspectionTarget` 是 `views.entries().find(accepts 含 tool-call)`（`dsh-client-ui-conversation/src/client/apply.ts:413-421`，按注册顺序），内置 `trajectory` 在 boot 就注册且 `accepts:['tool-call','request']`（`trajectory-snapshot-builder.ts:308-309`，默认 web-app 加载），deals 的 view 只在 snapshot 异步加载后注册（`cockpit-dock.ts:1448-1456`，仅 standalone）→ `.find` 永远先命中 trajectory。脚本等价模拟输出 `inspectCall("call_123") opens: trajectory`。V7.2 主推的跨视图直达链路实质失效（结果卡仍可见，卷宗可从 tab 进）。

## 分诊与授权

- 严重级：P1 — V7.2 合同点名「经 props.inspect() 直达 deals-session-desk」（Note:20、ARCHITECTURE.md:161），实际落到开发者 trajectory 视图（payload 不可读），CTA 失效。
- 表面 / 边界：`client/toolview.ts` / `cockpit-dock.ts` 的 view 注册 × DSH conversation view 解析 / ③ 注册（UI view）
- DSH 不变量：contract-declared navigation target
- 触及面：none
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定（DSH 源码逐行推导 + 等价模拟，未真浏览器点击）— `node /tmp/bughunt-r5/lane-g/probe-inspect-target.ts`
边界：`cockpit-dock.ts:1448-1456`（动态注册、async snapshot 后）；DSH `apply.ts:413-421`、`definition-registry.ts:17-21`（registration order）、`trajectory-snapshot-builder.ts:308-309`、`dsh-web-app/cordis.patch.yml:589-590` — 实际输出：

```text
inspectCall("call_123") opens: trajectory
expected by contract: deals-session-desk
```

期望：CTA 打开 deals-session-desk（或另走自有 openView 直接调用）。未验证边界：若真实 app 不加载 ui-trajectory（默认 web-app 确实加载）则不成立；建议真页确认。

## 根因（假设 → 已证）

`inspectionTarget` 用 `views.entries().find(...)` 按注册序取第一个 accepts 匹配；内置 trajectory 同步 boot 注册先于 deals 的异步注册；`accepts` 无法表达优先级。

## 牵出的失败类

内建视图先占同名 accepts 导致插件跨视图直达失效（view registration order shadowing）｜处置：本轮仅建卡。

## 修法

新增 promoteSessionDeskInspectionTarget(views)：在 register 后把 deals-session-desk 定义提到 views.definitions Map / entries() 缓存最前（并 refresh）；DSH inspectionTarget=entries().find(accepts includes) → props.inspect() 选到 deals-session-desk，不再被先注册的 trajectory 抢占。

## 修复判据

假 registry [trajectory, deals-session-desk] → 调用后 entries().find(accepts tool-call).target === deals-session-desk；request-only 仍 trajectory。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-d1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch D1（首轮 3 P1 → 修 → 复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/session-desk-view.ts",
    "packages/dsh-deals-butler/src/client/cockpit-dock.ts",
    "tests/client/archetype-studio.client.test.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-364' tests/client/archetype-studio.client.test.ts",
    "exit": 1,
    "output": "BUG-364 新回归断言在 cc44c22 基线 worktree 复跑失败（红；8 个新测试全红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-364' tests/client/archetype-studio.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/archetype-studio.client.test.ts"
  },
  "mistakeClass": "view-registration-order-shadowing",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "client React 状态/可见性与 DSH 运行时字段契约；无编译期类型或集中门禁可直接捕获"
}
```
