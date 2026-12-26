---
status: 排查中
severity: P2
opened: 2026-12-27
source: contract
---

# BUG-481：移动端 Config Hub「眼前生意」按钮从会话进入时回空面板（selectPanel null）

> 严重级别：P2｜发现：2026-12-27｜状态：排查中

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

## 根因定位

`config-hub-view.ts:158-162` mobileNavHome onClick → `returnFromConfigHub()`；`connector-model.ts:2171-2179` 按 previousPanelId 回退。

## 去重

无同题归档卡。
