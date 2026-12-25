---
status: 已修
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-323：shared 模式整个 ArchetypeHubView 不可达：默认 shellMode 下 6+1 规程工作室无入口，只读分支成死代码

> 严重级别：P1｜发现：2026-12-25｜状态：已修

## 抓法

第五轮 lane G：在 shared 模式挂载 register 插件，观察 main 注册列表与首页 CustomizationStudio 的 archetype 标记；对照 V7.2 Note:21/ARCHITECTURE.md:161「不隐藏 ArchetypeHubView」

## 症状

`shared` shellMode（默认模式）下整个 `ArchetypeHubView`（6+1 规程工作室：流程/公式/定制子页）完全不可达：`deals-config-hub` 动态 main 面板只在 `standalone` 注册（`cockpit-dock.ts:1524-1559`），`config-hub-view.ts:34` 对非 standalone 直接 `return null`；首页「数据与口径」的 `CustomizationStudio` 又不传 `onlyTab`（`index.ts:1022`），而 `customization-view.ts:453-468` 的 `ArchetypeHubView` 只在 `onlyTab === 'rules'` 分支渲染。结果 `canPersistOverrides:false` 只读分支成死代码，shared 模式下看不到任何规程工作室。

## 分诊与授权

- 严重级：P1 — 合同明确「`shared` 模式下保持只读规程浏览（`canPersistOverrides: false`），不隐藏 `ArchetypeHubView`」（V7.2 Note:21、ARCHITECTURE.md:161、client AGENTS.md:9）；shared 是默认 shellMode（`session-fusion.ts` 默认 shared），影响面大。不阻断主审单流程，故非 P0。
- 表面 / 边界：`client/cockpit-dock.ts` × `config-hub-view.ts` × `customization-view.ts` / ① 挂载/可见性
- DSH 不变量：contract-declared surface must be reachable
- 触及面：none（本轮只报不修）
- 授权：自授权（P1/P2 修理型）；用户 2026-12-25 直派「把全部 bug 修完」

## 复现

复现状态：稳定 — `node /tmp/bughunt-r5/lane-g/test-shared-studio.ts`
边界：`cockpit-dock.ts:1431-1518,1524-1559`（仅 standalone 注册）；`config-hub-view.ts:34`（shared return null）；`customization-view.ts:453-468`；`index.ts:72-95,1022` — 实际输出：

```text
has deals-config-hub main in shared? false
main registrations: [ 'main:deals' ]
home CustomizationStudio (shared, default tab) has archetype hub? false
has any archetype marker? false
config hub shared guard present? true
```

期望：shared 下至少能从首页「数据与口径」/规则区进入只读 `ArchetypeHubView`（无保存按钮，显示只读提示 `studioReadonlySharedNote`）。

## 根因（假设 → 已证）

shared 下既无 `deals-config-hub` 动态 main 面板，首页 `CustomizationStudio` 也没传 `onlyTab='rules'`、不渲染 `ArchetypeHubView`；`archetype-hub-view.ts:951,958-978` 的 `canPersistOverrides` 只在 `customization-view.ts:463` 的 `onlyTab==='rules'`（splitLayout=true → 永远 true）传，shared 路径永远传不到 false。

## 牵出的失败类

合同承诺的只读降级入口在默认模式下不可达（dead readonly branch）｜处置：本轮仅建卡。

## 修法

customization-view 的 tab === 'rules' 分支（onlyTab=null 的首页数据与口径路径）在 data.archetypes 存在时也渲染 ArchetypeHubView（canPersistOverrides: splitLayout → shared false 只读），与 onlyTab==='rules' 的独立壳分支同构；EN 模式下 override 路径根改为 custom-overrides/archetypes，避免英文界面泄中文硬编码路径。

## 修复判据

CustomizationStudio(onlyTab=null, initialTab=rules) 树中存在 ArchetypeHubView 且 props.canPersistOverrides === false（shared 只读提示可达）。

去向：none

## 修复落地（2026-12-25）

审查：通过 — reviewer-batch-d1（独立只读非实现者 · interrogate 破壁验收）/ 2026-12-25 / Batch D1（首轮 3 P1 → 修 → 复审 PASS）

```json fix-evidence
{
  "changes": [
    "packages/dsh-deals-butler/src/client/customization-view.ts",
    "tests/client/archetype-studio.client.test.ts",
    "packages/dsh-deals-butler/src/client/archetype-hub-view.ts"
  ],
  "red": {
    "command": "node --test --test-name-pattern='BUG-323' tests/client/archetype-studio.client.test.ts",
    "exit": 1,
    "output": "BUG-323 新回归断言在 cc44c22 基线 worktree 复跑失败（红；8 个新测试全红）"
  },
  "green": {
    "command": "node --test --test-name-pattern='BUG-323' tests/client/archetype-studio.client.test.ts",
    "exit": 0
  },
  "guard": {
    "path": "tests/client/archetype-studio.client.test.ts"
  },
  "mistakeClass": "shared-studio-unreachable-readonly",
  "leverageLayer": "L3",
  "whyHigherLayerFailed": "client React 状态/可见性与 DSH 运行时字段契约；无编译期类型或集中门禁可直接捕获",
  "secondaryGuard": "tests/client/v2-seven-gaps-ui.client.test.ts"
}
```
