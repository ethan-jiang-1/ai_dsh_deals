---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-177：ConfigHub「高级与 AI 代配」Tab 的 AI / 自定义 MCP 表单草稿切换 Hub Tab 即被静默卸载清空

> 严重级别：P1｜发现：2026-12-22｜状态：已修

## 抓法

client 真实 React DOM（jsdom）+ 源码直载：advanced 输入草稿 → 切 sources → 切回 advanced 读 ai-concierge-input value。

## 症状

ConfigHub「高级与 AI 代配」Tab 的 AI / 自定义 MCP 表单草稿切换 Hub Tab 即被静默卸载清空：真 React DOM（jsdom + 源码直载）在 advanced 的 ai-concierge-input 输入「我的配置草稿」→ 切 sources → 切回 advanced，输入框 value 变回 ""。mcpName/mcpUrl/mcpCred 同属被卸载组件的本地 state（同一根因）。

## 分诊与授权

- 严重级：P1 — 正常界面导航（点另一个 Tab 看资料再回来）就静默丢失用户已输入的整段 AI 指令与 MCP 表单，无警告。
- 表面 / 边界：client（config-hub-view.ts / config-bay-view.ts）
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-22 直派「好啊，bug 都得修啊」+ 要求 set up goal 自主执行——修复已授权，按缺陷通道修复。

## 复现

复现状态：稳定 — `node runtime/hunt2/client-followup/repro-config-draft-loss.ts`（exit 1 = 缺陷复现；需要 /tmp/domtest 的 jsdom，本轮临时安装）。

依据：config-hub-view.ts:100-128 在同一父位置按 activeTab 返回不同组件类型（advanced=ConfigBayView，sources=ConnectorIntakeView 等）；ConfigBayView 的 aiInput/mcpName/mcpUrl/mcpCred 是组件本地 useState（config-bay-view.ts:24-28），value 只绑定这些 state，无持久化、无恢复、无离开提示。

## 根因（假设 → 已证）

已证 — React 对同位置元素类型变更会卸载旧子树并销毁其 state；state 未提升到 connectorStore，也没有草稿/确认机制。

## 修法

AI/MCP 表单草稿提升到 connectorStore.advancedDraft（新 setAdvancedDraft），ConfigBayView 改受控读 store，Hub Tab 卸载不再清空。

## 牵出的失败类

同「Tab 切换卸载本地 state 丢草稿」失败类。处置：本轮进入修复（用户 2026-12-22 直派「bug 都得修」）。

## 修复判据

- 复现脚本 exit 0（切回后草稿仍在，或切换前明确提示）；修前 exit 1。
- 负控/邻接：其它 tab 的既有状态行为不变。

## 修复落地（2026-12-22）

审查：通过 — 2026-12-22 Lead 复核（先红后绿复跑、邻接/负控与相关门禁通过）。

去向：none

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/config-bay-view.ts",
    "tests/client/client-state-edge.client.test.ts"
  ],
  "red": {
    "command": "node runtime/hunt2/client-followup/repro-config-draft-loss.ts",
    "exit": 1,
    "output": "repro exited 1（缺陷复现，详见该卡 ## 复现）"
  },
  "green": {
    "command": "node runtime/hunt2/client-followup/repro-config-draft-loss.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/client-state-edge.client.test.ts"
  }
}
```
