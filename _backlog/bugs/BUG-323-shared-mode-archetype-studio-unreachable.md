---
status: 排查中
severity: P1
opened: 2026-12-25
source: contract
---

# BUG-323：shared 模式整个 ArchetypeHubView 不可达：默认 shellMode 下 6+1 规程工作室无入口，只读分支成死代码

> 严重级别：P1｜发现：2026-12-25｜状态：排查中

## 抓法

第五轮 lane G：在 shared 模式挂载 register 插件，观察 main 注册列表与首页 CustomizationStudio 的 archetype 标记；对照 V7.2 Note:21/ARCHITECTURE.md:161「不隐藏 ArchetypeHubView」

## 症状

`shared` shellMode（默认模式）下整个 `ArchetypeHubView`（6+1 规程工作室：流程/公式/定制子页）完全不可达：`deals-config-hub` 动态 main 面板只在 `standalone` 注册（`cockpit-dock.ts:1524-1559`），`config-hub-view.ts:34` 对非 standalone 直接 `return null`；首页「数据与口径」的 `CustomizationStudio` 又不传 `onlyTab`（`index.ts:1022`），而 `customization-view.ts:453-468` 的 `ArchetypeHubView` 只在 `onlyTab === 'rules'` 分支渲染。结果 `canPersistOverrides:false` 只读分支成死代码，shared 模式下看不到任何规程工作室。

## 分诊与授权

- 严重级：P1 — 合同明确「`shared` 模式下保持只读规程浏览（`canPersistOverrides: false`），不隐藏 `ArchetypeHubView`」（V7.2 Note:21、ARCHITECTURE.md:161、client AGENTS.md:9）；shared 是默认 shellMode（`session-fusion.ts` 默认 shared），影响面大。不阻断主审单流程，故非 P0。
- 表面 / 边界：`client/cockpit-dock.ts` × `config-hub-view.ts` × `customization-view.ts` / ① 挂载/可见性
- DSH 不变量：contract-declared surface must be reachable
- 触及面：none（本轮只报不修）
- 授权：本轮只报不修（用户 2026-12-25 直派）；卡片停在 `排查中`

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
