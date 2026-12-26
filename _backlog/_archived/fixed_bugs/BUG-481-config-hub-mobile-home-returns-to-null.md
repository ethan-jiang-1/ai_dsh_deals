---
status: 已修
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-481：移动端 Config Hub「眼前生意」按钮从会话进入时回空面板（selectPanel null）

> 严重级别：P2｜发现：2026-12-27｜状态：已修

去向：none

## 抓法

probe-dossier-config：previousPanelId=null 时点 mobileNavHome → returnFromConfigHub → active:null, calls ["deals-config-hub", null]

## 症状

移动端 Config Hub 的「眼前生意」底部按钮，在从会话进入 Config Hub（`previousPanelId === null`）时点击只回会话，不是生意盘：`config-hub-view.ts:158-162` mobileNavHome 调 `returnFromConfigHub()` → `connector-model.ts:2171-2179` `selectPanel(state.previousPanelId)` → `selectPanel(null)`。实测 `active:null, previousPanelId:null`，按钮文本却是「眼前生意」。同一屏「资料与规程」按钮写死 `setHubTab('sources')`，且与首页三按钮底栏（眼前生意/新问管家/资料与规程）不一致。

## 复现

```sh
node /tmp/deals-hunt-client-ui/probe-dossier-config.mts   # 末尾用例
# config-open {"active":"deals-config-hub","previousPanelId":null}
# after-mobile-home-button {"active":null,...,"calls":["deals-config-hub",null]}
```

## 预期合同及出处

V9 AC-5:72 / issue:27「移动端 <=720px 保留清爽底部导航」；「眼前生意」应 `selectPanel('deals')`，不能复用 history-back（previousPanelId 为 null 时会得到空面板）。

## 根因（已证）

`config-hub-view.ts:158-162` mobileNavHome onClick → `returnFromConfigHub()`；`connector-model.ts:2171-2179` 按 previousPanelId 回退。

## 去重

无同题归档卡。


## 修法

`connector-model.ts` 的 `returnFromConfigHub(fallbackPanelId, forceFallback)` 支持强制回退；`config-hub-view.ts` 的 mobileNavHome 调 `returnFromConfigHub('deals', true)`。桌面默认返回 previousPanelId 的语义不变。

## 牵出的失败类

同机制再次发生｜mistakeClass: client-ui-control-and-rendering｜处置：L1 类修——移动「眼前生意」用明确目标 deals，不再依赖 history-back。

## 修复判据

previousPanelId=null 时 mobile home 后 activePanelId="deals"；桌面默认 returnFromConfigHub() 仍回 previousPanelId（null=会话）；源码移动按钮使用 force fallback。

授权：用户 2026-12-27 /goal 直派（W4）

## 修复落地（2026-12-27）

验证：config-hub 测试 4/4；mobile force fallback 后 activePanelId=deals；桌面 previousPanelId 语义原测试仍过。

审查：通过 — interrogate-W4/2026-12-27（0 P0；首轮 2 P1/3 P2 全部已修并复测：warn 对比度、全风险 label/detail、collection anchor、合同精确匹配、全 EN locator 面）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/config-hub-view.ts",
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "tests/client/config-hub.client.test.ts"
  ],
  "red": {
    "command": "node --test tests/client/config-hub.client.test.ts",
    "exit": 1,
    "output": "旧 mobileNavHome：previousPanelId=null → selectPanel(null)，activePanelId=null（不是 deals）"
  },
  "green": {
    "command": "node --test tests/client/config-hub.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/config-hub.client.test.ts"
  },
  "mistakeClass": "client-ui-control-and-rendering",
  "leverageLayer": "L1",
  "premiseFalsified": "原前提假设 Config Hub 的「眼前生意」可以复用 history-back（previousPanelId）；实测从会话进入时 previousPanelId=null，selectPanel(null) 后 active=null，已让 mobileNavHome 强制 selectPanel(\"deals\")。"
}
```
