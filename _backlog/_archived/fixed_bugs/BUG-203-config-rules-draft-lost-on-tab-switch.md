---
status: 已修
severity: P1
opened: 2026-12-22
source: contract
---

# BUG-203：配置中心「业务规则口径」Tab 的规则草稿在切 Tab 或关 Hub 后静默清空（BUG-177 同类剩余）

> 严重级别：P1｜发现：2026-12-22｜状态：已修

去向：none

## 抓法

第三轮 L4 有状态 hook：在 ConfigHub rules Tab 改 #dbt-rule-th 60→77、#dbt-rule-fl 12→9.5，切 lineage 再切回，看草稿是否保留（对照 BUG-177）

## 症状

ConfigHub「业务规则口径」Tab：改 #dbt-rule-th 60→77、#dbt-rule-fl →9.5，preview JSON 出现 7700；setHubTab('lineage') 再 setHubTab('rules') 回来 → #dbt-rule-th 回 "60"、#dbt-rule-fl 回 "12"，77/9.5 的草稿与 7700 预览全部丢失。returnFromConfigHub() 卸载 config-hub 也同样。BUG-177 只把 ConfigBayView 的 advanced Tab 表单提升到 connectorStore，RulesStudioView 的 thresholdPct/floorPct/targetPct 仍是本地 useState。

## 分诊与授权

- 严重级：P1 — 正常导航（看下血缘再回来）就丢用户已填的规则输入与 JSON 源；与 BUG-177 同已裁定 P1 的失败类。
- 表面 / 边界：client config-hub-view + customization-view / ② 行为
- DSH 不变量：不适用
- 触及面：none（只报告）
- 授权：用户 2026-12-23 明确授权按批次计划修复全部 BUG-185–244

## 复现

复现状态：稳定。node /tmp/l4-rules-draft-loss.ts（lead 复跑 exit 1）：

  setHubTab('rules') → #dbt-rule-th 60 改为 "77"、#dbt-rule-fl 设为 "9.5"（preview JSON 含 7700）
  setHubTab('lineage') → setHubTab('rules') → actual #dbt-rule-th="60" #dbt-rule-fl="12"
  AssertionError: ConfigHub rules-tab draft was lost on tab switch

期望：切回后输入仍是 77/9.5（与 BUG-177 的 advancedDraft 待遇一致）。

## 根因（假设 → 已证）

config-hub-view.ts:99-128 按 activeTab 换不同组件类型 → 卸载；customization-view.ts:199-220,432-434 / RulesStudioView 的本地 state 随卸载清空。OPERATIONS.md:43 说明该 Tab 支持精确回填与增量草稿。

## 牵出的失败类

ConfigHub 草稿丢失，第 2 次｜BUG-177 同失败类剩余 Tab｜处置：待用户决定修复。


## 修法

对齐 BUG-177 advancedDraft 模式，将 RulesStudioView 规则草稿提升到 connectorStore.rulesDraft（HomeView data 视图亦提升到本地 state）。

## 修复判据

在 ConfigHub rules Tab 修改 77 后切 lineage 再切回仍保留 77。

## 修复落地（2026-12-23）

审查：通过 — 自审 diff 与边界回归/2026-12-23/BUG-203

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/connector-model.ts",
    "packages/dsh-deals-butler/src/client/config-hub-view.ts",
    "packages/dsh-deals-butler/src/client/customization-view.ts",
    "packages/dsh-deals-butler/src/client/index.ts",
    "tests/client/session-state-guards.client.test.ts"
  ],
  "red": {
    "command": "node /tmp/l4-rules-draft-loss.ts",
    "exit": 1,
    "output": "AssertionError: ConfigHub rules-tab draft was lost on tab switch: #dbt-rule-th went from \"77\" back to \"60\""
  },
  "green": {
    "command": "node /tmp/l4-rules-draft-loss.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/session-state-guards.client.test.ts"
  }
}
```
