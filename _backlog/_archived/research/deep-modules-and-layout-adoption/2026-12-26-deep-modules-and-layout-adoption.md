---
topic: deep-modules-and-layout-adoption
intent: 记录对照 mattpocock-skills/02-deep-modules-and-layout 的四桶分流裁决、已落地破环与 TS AST 边界门禁实验数据、基于 git log 热点的只读深化候选与显式拒绝理由
---

# 借鉴 `02-deep-modules-and-layout`：实验记录、热点深化扫描与拒绝清单

> **外部参考**：`/Users/bowhead/mattpocock-skills/_for_coding_agents/02-deep-modules-and-layout/`（`INDEX.md`、`deepening.md`、`design-it-twice.md`、`directory-and-boundaries.md`、`hotspot-architecture-scan.md`、`repo-navigation-and-rules.md`）。
> **硬约束基线**：TypeScript-only（`.ts`）、零外部运行时 npm 包、零新增显式 `any`、零修改 `presets/deals.patch.yml`、零公共行为变更（`deals_*` 工具 schema / Host 路由 / 包 `exports`）。

---

## 1. 四桶分流矩阵（覆盖全部 6 份参考文档）

| 参考文件 | 核心主张 | 分流桶 | 在本仓的处置与证据 |
|---|---|---|---|
| `INDEX.md` | 深模块词表、Deletion Test、反巨型 Barrel、机械边界优于散文、小入口优于大 Barrel | **已部分具备 + 高信心补齐** | 本仓已有「同一事实一个 owner」与 zero-dep TS AST 门禁；本次补上 [module-boundaries.ts](../../../../checks/rules/module-boundaries.ts) 机械锁死环依赖、反 `export *` Barrel、分层方向与 `client` 传递浏览器安全。 |
| `directory-and-boundaries.md` | 用静态依赖检查器咬死入口/分层/无环，做 Pass → Fail → Pass 证咬合 | **高信心落地（裁剪实现）** | 拒绝引入 `dependency-cruiser` 与 `.cjs`；改用仓库原生 `typescript` AST 实现 5 条确定性规则 + 7 个正反契约单测 + 5 条 `gate-negative.ts` 变异。未强推 `src/packages/<domain>/` 物理重构。 |
| `deepening.md` | 四类依赖分型（In-process/Local-substitutable 零 Port；跨网络/外部用 SDK-style Port）、Replace Don't Layer | **已具备（不重复造轮子）** | `src/engine/` 已保持纯计算/本地替身零投机性 FS Port；`workflow-runner.ts` 与 `connector-model.ts` 已用具名 SDK-style Port。`Replace, Don't Layer` 留作未来真实深化某个簇时的纪律，不回溯删既有单测。 |
| `hotspot-architecture-scan.md` | 基于 `git log` 变更热点的只读走读、Deletion Test + Surface Reduction Test、反虚报刹车、只交 Top Recommendation 后硬停手 | **实验已执行，待拍板** | 见 §4：完成最近 60 提交热点扫描并筛出 1 项 `Strong`、3 项 `Worth exploring`、若干 `Speculative`（明确不动刀）；未擅自实施重构。 |
| `design-it-twice.md` | 仅对高杠杆核心 seam 动用 fresh-context 互斥硬约束生成 ≥3 套差异方案，拍板前零代码修改 | **按需方法候选** | 未强建新流程文件；建议作为 §4 首选候选（单型与工作流引擎簇）下一次 fresh 会话的前置探索法，可复用现有 `codebase-design` 技能。 |
| `repo-navigation-and-rules.md` | 机械规则转检查、反 Cache（不抄文件列表/脚本/易腐计数）、就近共置、1 跳强触发指针 | **高信心局部落地 + 部分拒绝** | 清理 [checks/README.md](../../../../checks/README.md) 3 处过期手工计数，根 [AGENTS.md](../../../../AGENTS.md) 补 1 跳 `docs/GLOSSARY.md` 指针，精简 `src/{engine,client,tools}/AGENTS.md` 长行；明确拒绝建 `CODING_STANDARDS.md`、`docs/adr/` 与根 `GLOSSARY.md`。 |

---

## 2. 实验一：机械模块边界（零依赖 TS AST 替代 `dependency-cruiser`）

### 初始实测发现（改造前基线）

在 `packages/dsh-deals-butler/src`、`packages/dsh-deals-companion-template/src`、`checks`、`tools`、`probes` 上执行 TS AST 静态导入图扫描，当场捕获 **5 个循环依赖（含 1 个运行时环）**、**1 处 `engine -> tools` 反向越层**、**1 处违反口头文档规矩的 `tools -> probes` 反向依赖**（`export *` Barrel 基线为 **0**）：

1. **运行时环 + 类型环 1**：`src/engine/deal-economics-core.ts ↔ src/engine/declarative-eval.ts`（`deal-economics-core` 在运行时调用 `assertValidEvaluationResult`）。
2. **三跳环 2**：`deal-economics-core.ts -> declarative-eval.ts -> workflow-gate-core.ts -> deal-economics-core.ts`。
3. **类型环 3**：`declarative-eval.ts ↔ workflow-gate-core.ts`（`declarative-eval` 仅 `import type` 了 3 个工作流契约类型）。
4. **类型环 4**：`src/engine/blueprint-loader.ts ↔ src/engine/archetype-registry.ts`（`blueprint-loader` 仅 `import type DealsArchetypeRegistry`）。
5. **类型环 5**：`src/tools/deal-command.ts ↔ src/tools/tooling.ts`（`deal-command` 仅 `import type` 了 `DealsToolsConfig` / `ToolAgentLike`）。
6. **`engine -> tools` 越层**：`src/engine/workflow-gate-core.ts` 运行时导入 `../tools/analyze-schema.ts`。
7. **`tools -> probes` 口头规矩破防**：`tools/AGENTS.md` 已明文写着「禁止从 `probes/` 导入代码」，但 [behavior-eval-evidence.ts](../../../../tools/governance/behavior-eval-evidence.ts) 实际导入了 `../../probes/behavior-eval/scenario-ids.ts`。这正是 `02-deep-modules-and-layout` 第二法（“散文规则无法让 CI 报红”）的实证。

### 零行为变更破环方案（已落地）

- `src/tools/analyze-schema.ts` 下沉并删除旧壳 → [analyze-payload-schemas.ts](../../../../packages/dsh-deals-butler/src/engine/analyze-payload-schemas.ts)（同步 `workflow-gate-core.ts`、`tooling.ts`、`tests/tools/analyze-boundary.contract.test.ts`）。
- `assertValidEvaluationResult` 与 `isPlainRecord` 迁回真正 owner [deal-economics-core.ts](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts)，[declarative-eval.ts](../../../../packages/dsh-deals-butler/src/engine/declarative-eval.ts) 改为单向导入并显式具名 re-export（无 `export *`）。
- 纯契约常量、类型与 `buildWorkflowOverrideJson` 抽出为 [workflow-contract.ts](../../../../packages/dsh-deals-butler/src/engine/workflow-contract.ts)；`declarative-eval.ts` 与 `client/archetype-hub-view.ts` 改为只引该纯叶模块，[workflow-gate-core.ts](../../../../packages/dsh-deals-butler/src/engine/workflow-gate-core.ts) 显式具名 re-export 保兼容。
- [blueprint-loader.ts](../../../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts) 成为 `Layer2ArchetypeOverride` 唯一声明处并定义 `ArchetypeRegistryLike`，`archetype-registry.ts` 改为 `DealsArchetypeRegistry extends ArchetypeRegistryLike`（编译期锁死零漂移，不再反向导入）。
- [deal-command.ts](../../../../packages/dsh-deals-butler/src/tools/deal-command.ts) 改为泛型 `<TAgent = unknown>` 与窄化 `DealCommandConfigLike`（零影子 `AgentLike`），不再反向导入 `tooling.ts`。
- `SCENARIO_IDS` 唯一事实源迁入零导入纯叶模块 [behavior-eval-scenarios.ts](../../../../checks/lib/behavior-eval-scenarios.ts)；`checks/rules/behavior-eval-evidence.ts` 与 `probes/behavior-eval/scenario-ids.ts` 均显式具名 re-export，`tools/governance/behavior-eval-evidence.ts` 直接引该纯叶，避免将全量门禁/CLI 模块拖进 `probes/`。

### 机械守卫与副产物收益

- 新增 [checks/rules/module-boundaries.ts](../../../../checks/rules/module-boundaries.ts)（零外部依赖、零显式 `any`），编排进 [checks/verify.ts](../../../../checks/verify.ts)，锁死 **7 条规则**：
  1. `no-circular-imports`（runtime + type-only 全拦截）
  2. `no-star-reexport-barrel`（禁 `src/` 内 `export *`）
  3. `layer-direction-boundary`（严格单向分层：`engine -> engine`、`client/host/tools -> self | engine`）
  4. `client-transitive-browser-safety`（从 `src/client/index.ts` 出发沿 runtime 边传递检测 `node:*`、裸 Node 内建模块 `isBuiltin(spec)` 与 `host/`/`tools/`，保留 `type-only` 导入兼容）
  5. `tools-no-probe-import`（`tools/` 禁引 `probes/`）
  6. `package-src-containment`（`packages/<pkg>/src/` 禁通过相对路径逃出所属包 `src/`）
  7. `tests-folder-is-private`（`packages/`、`checks/`、`tools/`、`probes/`、`benchmarks/` 禁引 `tests/`）
- **Pass → Fail → Pass 证咬合**：正反契约测试见 [module-boundaries.contract.test.ts](../../../../tests/checks/module-boundaries.contract.test.ts)；[gate-negative.ts](../../../../checks/gate-negative.ts) 新增 **7 条**真实副本变异（每条均精确验证报红消息并复原）。
- **意外棘轮收紧**：将 `buildWorkflowOverrideJson` 迁出 `workflow-gate-core.ts` 后，顺带消除了 `code-invariants.ts` 中文件级 `plainObjVars` 对同名局部变量 `out` 的误撞，`workflow-gate-core.ts` 的 `no-plain-object-untrusted-dict` 上限从 `2` 收紧至 `1`（只降不升）。

---

## 3. 实验二：客户端打包体积与入口面对比

| 指标 | 改造前（`HEAD`） | 改造后 | 变化 |
|---|---:|---:|---:|
| `lib/client/index.js` 字节数 | `1,627,423` B | `1,497,536` B | **`-129,887` B (`-126.8 KiB`, `-7.98%`)** |
| 客户端辅助模块数 | `41` | `40` | `-1`（总 runtime 节点 `41`，含入口） |
| 含 `workflow-gate-core.ts`（~108 KiB） | 是 | **否** | 已切断泄漏 |
| 含 `analyze-schema.ts` / `analyze-payload-schemas.ts`（~14 KiB） | 是 | **否** | 已切断泄漏 |
| 含纯叶模块 `workflow-contract.ts` | 否 | **是** | 精准小入口 |
| 循环依赖（含 runtime / type-only） | `5`（runtime `1`） | **`0`（runtime `0`）** | 清零 |
| `engine -> tools` 反向依赖 | `1` | **`0`** | 清零 |
| `tools -> probes` 反向依赖 | `1` | **`0`** | 清零 |

---

## 4. 实验三：基于 `git log` 热点的只读深化巡检

### 近 60 提交高频变更热点（源码侧节选）

| 文件 | 变更次数（近 60 commits） | 备注 |
|---|---:|---|
| `src/tools/tooling.ts` | 15 | 工具注册、参数边界、守卫与执行编排集中点 |
| `src/client/locales.ts` | 15 | 中英双语文案单表（2,352L） |
| `src/client/connector-model.ts` | 14 | 连接器状态机与 RPC 适配（2,430L） |
| `src/tools/render.ts` | 13 | 模型可见文本渲染（994L） |
| `src/host/index.ts` | 12 | Host 路由、投影与服务提供（863L） |
| `src/engine/deal-economics-core.ts` | 12 | 6+1 单型纯 BigInt 经济核（2,768L） |
| `src/engine/blueprint-loader.ts` | 12 | Layer 0/1/2 蓝图合并与覆盖加载（1,402L） |
| `src/client/index.ts` | 11 | Client 入口与面板装配（1,621L） |
| `src/engine/home.ts` | 10 | 首页三问快照组装（594L） |
| `src/client/deal-canvas-view.ts` | 10 | 决策画布交互视图（850L） |
| `src/engine/workflow-gate-core.ts` | 9 | DAG、门禁状态机与确定性算子（2,461L） |
| `src/engine/declarative-eval.ts` | 9 | 声明式规则评估与覆盖导出（1,014L） |

### 深化候选卡片（严守双重过滤，不含具体接口代码，等待拍板）

#### Top Recommendation (`Strong`)：单型与工作流引擎簇深化

- **Files**：[deal-economics-core.ts](../../../../packages/dsh-deals-butler/src/engine/deal-economics-core.ts)、[declarative-eval.ts](../../../../packages/dsh-deals-butler/src/engine/declarative-eval.ts)、[workflow-gate-core.ts](../../../../packages/dsh-deals-butler/src/engine/workflow-gate-core.ts)、[workflow-contract.ts](../../../../packages/dsh-deals-butler/src/engine/workflow-contract.ts)、[blueprint-loader.ts](../../../../packages/dsh-deals-butler/src/engine/blueprint-loader.ts)、[archetype-registry.ts](../../../../packages/dsh-deals-butler/src/engine/archetype-registry.ts)。
- **Problem**：这 6 个文件合计 **`8,839` LOC、`210` 项导出（`82` 值 + `128` 类型）**，近 60 提交内合计 **`46` 次**热点变更（`deal-economics-core` 12 + `blueprint-loader` 12 + `workflow-gate-core` 9 + `declarative-eval` 9 + `archetype-registry` 4；新拆出的 `workflow-contract.ts` 除外）。虽然本次破环消除了循环依赖，但理解或修改一条“单型阈值 + 覆盖 + 工作流双门禁”规则仍需横跳 4–5 个大文件，内部辅助与公开面混杂。
- **Solution**：在**新 fresh 会话**中先跑一次 `Design It Twice`（互斥硬约束：极小表面积 / 最大扩展性 / 高频零样板 / 浏览器与 Node 严格切片），明确收敛出 2–3 个精准领域入口（纯计算评估、工作流契约/门禁、Layer 0–2 蓝图装配），把内部校验与辅助收进私有实现模块，并通过 `module-boundaries.ts` 锁死新入口。
- **Benefits**：提升 `locality`（单型/工作流变更集中在一处）与 `leverage`（调用方与测试无需再从 6 个大文件拼装 210 个导出）；`tests/engine/` 对该簇的测试可收敛到公开入口，不再随内部切分摇晃。
- **Before / After sketch**：
  ```text
  Before: callers/tests ──► 6 large files (8,839 LOC, 210 exports, mixed internal/public)
  After : callers/tests ──► 2–3 narrow domain entrypoints (contract / economics / loader)
                                └─ private internal submodules (unexported to callers/tests)
  ```
- **Strength**：`Strong` — 变更频率高、公开导出面明显过宽、本次破环已铺好单向依赖地基。**硬停手：等待 Owner 确认是否开 fresh 会话做 `Design It Twice`。**

#### Candidate 2 (`Worth exploring`)：共享纯数学与格式化 Owner 收敛

- **Files**：`src/engine/quote-core.ts`、`src/engine/deal-finance-core.ts`、`src/engine/money.ts`、`src/client/helpers.ts` 及 12 个导入 `quote-core.ts` 的 `src/client/*.ts` 文件。
- **Problem**：当前有 `12` 个客户端文件导入 `quote-core.ts`（多数非报价视图如 `session-bridge.ts`、`session-desk-view.ts`、`session-fusion.ts`、`toolview.ts`、`helpers.ts` 仅仅为了取 `formatWanFromCents` / `formatCentsBig` / `formatBpsBig` / `formatPersonDays`），且 `deal-finance-core.ts` 再次具名转发了 `quote-core.ts` 的 9 个数学/格式化函数。
- **Solution**：将零业务语义的 BigInt 舍入与金额/基点/人天格式化下沉到极小共享叶模块，让报价内核与非报价客户端视图平行依赖它，消解跨业务域耦合。
- **Benefits**：缩短非报价视图的依赖与理解路径，减少 `quote-core.ts` 变更对无关客户端模块的扩散半径。
- **Before / After sketch**：
  ```text
  Before: 12 client files (incl. non-quote views) ──► quote-core.ts (1,026L)
          deal-finance-core.ts ──re-export 9──► quote-core.ts
  After : quote-core.ts + deal-finance-core.ts + non-quote client views ──► tiny money-format leaf
  ```
- **Strength**：`Worth exploring` — 表面积减幅中等，宜在近期碰到 `quote-core.ts` 或打包瘦身需求时顺手做。

#### Candidate 3 (`Worth exploring`)：收紧 `probes -> tests` 与探索分层测试入口

- **Files**：`probes/e2e/fixtures.ts`、`tests/helpers/xlsx.ts`、以及直接跨入 `packages/dsh-deals-butler/src/` 72 个内部文件的 `441` 条测试导入边。
- **Problem**：`probes/e2e/fixtures.ts` 直接导入 `tests/helpers/xlsx.ts`（测试夹具被运行态探针反向依赖，类似 `tests-folder-is-private` 违规）；但全面实行 `tests-through-entrypoints` 会一次性改写 152 个测试文件。
- **Solution**：先将 `tests/helpers/xlsx.ts` 的轻量构造器下沉为共享夹具工具（阻断 `probes -> tests`）；`tests-through-entrypoints` 仅在新深化模块（如 Top Recommendation 落地后）按目录渐进开启。
- **Benefits**：切断探针对 `tests/` 内部目录的耦合，避免未来整理测试目录时静默炸断 E2E 探针。
- **Before / After sketch**：
  ```text
  Before: probes/e2e/fixtures.ts ──► tests/helpers/xlsx.ts
  After : probes/e2e/fixtures.ts + tests/ ──► shared xlsx fixture builder (zero probes -> tests)
  ```
- **Strength**：`Worth exploring` — 低成本、无公共行为风险，但当前并非痛点热点。

#### Candidate 4 (`Worth exploring`)：在 `_backlog/methods/` 补充轻量的 `Design It Twice` / 热点扫描触发导引

- **Files**：`_backlog/methods/README.md` 与既有 `codebase-design` 技能指针。
- **Problem**：目前仓内已有 `codebase-design` 技能，但 `_backlog/methods/` 尚未写明何时动用 `Design It Twice`（高杠杆核心 seam）以及何时跑只读热点巡检（大改动前预重构）。
- **Solution**：仅补极短的触发条件与成本护栏（10–20 行），不复制上游长文。
- **Benefits**：避免后续在低风险 helper 上滥开多子代理，也避免在高杠杆引擎重构前跳过防锚定探索。
- **Before / After sketch**：
  ```text
  Before: codebase-design skill exists externally; no repo-local trigger bar in _backlog/methods/
  After : 1-row trigger pointer in _backlog/methods/README.md ("core seam -> Design It Twice; pre-refactor -> Hotspot Scan")
  ```
- **Strength**：`Worth exploring` — 收益来自流程纪律，非机械门禁。

#### 反虚报刹车（`Speculative` — 明确不动刀）

- **扁平 `src/client/` 强制嵌套目录重构**：过不了 **Surface Reduction Test**——只把文件搬进更多子目录不减少任何公开接口或跨文件跳转复杂度，反而容易搅乱既有打包假设与测试路径。
- **极小但高价值的独立模块**（`src/engine/risks.ts` 18L、`src/engine/values.ts` 60L、`src/engine/session-evidence.ts` 64L）：均通过 **Deletion Test**——删掉任一个都会让风险登记表、未知语义解析或会话证据键归一化散落回多个调用方，切勿为了“消灭小文件”而内联。

---

## 5. 兼容性、副作用与爆炸半径深度审计（Promote 前置审查）

### 5.1 本次已落地改动的对抗性自审（5 项真实隐患已闭环修复）

1. **`triggerDigest` 静默漏刷回归**：把 `src/tools/analyze-schema.ts` 迁到 `src/engine/analyze-payload-schemas.ts`、把 `SCENARIO_IDS` 迁出 `probes/behavior-eval/` 后，两份 model-visible 契约一度落出 `BEHAVIOR_EVAL_TRIGGER_PATHS`。已将两者显式补回 [behavior-eval-evidence.ts](../../../../checks/rules/behavior-eval-evidence.ts) 与 [BEHAVIOR-EVAL-PROTOCOL.md](../../../../docs/verification/BEHAVIOR-EVAL-PROTOCOL.md)，并新增单测断言改动任一文件都会令旧 digest 失效。
2. **探针模块加载耦合过重**：初版 `probes/behavior-eval/scenario-ids.ts` 直接 re-export `checks/rules/behavior-eval-evidence.ts`，会把完整门禁/CLI 校验逻辑拖入探针。已改迁至零导入纯叶 [checks/lib/behavior-eval-scenarios.ts](../../../../checks/lib/behavior-eval-scenarios.ts)。
3. **影子类型契约漂移风险**：初版 `ArchetypeRegistryOverrideLike` 与 `DealCommandAgentLike` 复制了原接口字段。现已收敛为单一事实源：`blueprint-loader.ts` 唯一声明 `Layer2ArchetypeOverride` 且 `DealsArchetypeRegistry extends ArchetypeRegistryLike`（编译期锁死零漂移），`archetype-registry.ts` 仅 `export type { Layer2ArchetypeOverride }` 保持兼容；`deal-command.ts` 改为泛型 `<TAgent = unknown>` 并移除冗余 `DealCommandAgentLike`（`DealCommandConfigLike` 窄化为 `{ readonly dataDir?: string }`）。
4. **`module-boundaries.ts` 两个静态盲区**：补充 Rule 6 `package-src-containment`（拦截 `packages/<pkg>/src/` 相对路径逃出本包 `src/`，含跨包耦合与逃向 `tools/`/`checks/`），并在 Rule 4 引入 `node:module` `isBuiltin(spec)` 以捕获不带 `node:` 前缀的裸内建模块（如 `import fs from 'fs'`），补齐契约单测与 1 条 `gate-negative` 变异。
5. **棘轮收紧与产物无残留实证**：核验 `HEAD:workflow-gate-core.ts` 第 `1272` 行（`const out = Object.create(null)`）与第 `2604` 行（`buildWorkflowOverrideJson` 静态键 `const out = { archetypeId }`）确认 `2 -> 1` 收紧确系文件级 `plainObjVars` 同名碰撞消除，而非漏检原型污染；实际动态键赋值仍在 `cloned[listKey]` / `cloned[path]`（第 `1582`/`1587` 行）受棘轮看护。同时核验 `packages/dsh-deals-butler/lib/` 零残留 `lib/tools/analyze-schema.js`，`packages/dsh-deals-companion-template` 零编译期 `src/` 耦合。

### 5.2 未来候选的完整爆炸半径与 7 类隐藏地雷

| 候选 | 实测爆炸半径 | 真实收益 | 兼容性与副作用风险 | 修正后建议 |
|---|---|---|---|---|
| **Candidate 1**：单型与工作流引擎簇深化（6 文件 `8,839` LOC / `210` 导出 / `46` 热点变更） | **`73` 活跃文件**（`23 src / 24 tests / 4 checks / 3 probes / 1 tools / 4 docs / 10 notes / 4 other`） | 中期提升修改局部性；**当前 V0.1 活跃 `待落地` = `0`** | **高**：触发下方 7 类耦合地雷 | **已转入 [triggers.md](../../../triggers.md) 按 Spec 触发**（等 V0.2 M3 或下一条触及内核的真实 Spec 到来时启动） |
| **Candidate 2**：`quote-core.ts` 格式化叶模块拆分 | **`72` 文件**（`30 src / 22 tests / 4 checks / 4 docs / 5 notes / 7 other`） | **客户端体积收益 `0` B**（`sandbox-view.ts` 与 `deal-brief-drawer.ts` 仍依赖 `evaluateQuoteSandbox`） | **中高**：牵动 30 个源码与 22 个测试文件却不减包体积 | **已明确放弃**（ROI 为负，不值得挪动） |
| **Candidate 3**：将 `tests/helpers/xlsx.ts` 迁出 `tests/`，消除 `probes -> tests` 与 `benchmarks -> tests` | **`8` 个代码文件**（`0 src / 0 checks / 6 tests / 1 probe / 1 benchmark`；另 `1 note` + 本研究 md） | 切断运行态探针与基准对 `tests/` 内部路径的反向依赖 | **极低**：零生产包变化、零 `triggerDigest` 变化、零 `lib/` 变化 | **已落地**：迁为严格零 `any` 的 [xlsx-builder.ts](../../../../tools/test/xlsx-builder.ts) + Rule 7 `tests-folder-is-private` |
| **Candidate 4**：在 `_backlog/methods/README.md` 补 1 行 `Design It Twice` / `Hotspot Scan` 触发指针 | **`1` 份文档** | 沉淀成本护栏，防低风险场景过度派子代理 | **零** | **已落地**：[methods/README.md](../../../methods/README.md) |

**Candidate 1 的 7 类硬耦合地雷（挪动/拆文件必踩）**：
1. **源码文本 grep 门禁**：[checks/rules/archetypes.ts](../../../../checks/rules/archetypes.ts) 第 `359` 行与 `tests/engine/archetype-blueprints.contract.test.ts:497` 直接 `readFileSync('deal-economics-core.ts' + 'quote-core.ts')` 查 `key: '${kernelKey}'`；拆文件不改这两处必红。
2. **动态按文件名加载**：[checks/rules/archetypes.ts](../../../../checks/rules/archetypes.ts) 第 `280–284` 行硬编码 5 个引擎文件名走 `importEngine(...)`。
3. **硬编码浏览器安全白名单**：[checks/rules/bundle.ts](../../../../checks/rules/bundle.ts) 第 `465–469` 行按文件路径后缀列举受限模块。
4. **棘轮按路径锁定**：[code-invariants-ratchet.json](../../../../checks/rules/code-invariants-ratchet.json) 绑定精确路径，叠加文件级 `plainObjVars` 拆文件后的计数漂移。
5. **`checks/gate-negative.ts` 变异目标**：硬编码 `26` 处 `packages/dsh-deals-butler/src/...` 路径，挪动文件会直接破坏负控基准。
6. **`BEHAVIOR_EVAL_TRIGGER_PATHS` 静默漏刷**：移动任何影响模型可见 schema/文案的文件，若漏更新触发列表会让 `triggerDigest` 失明。
7. **`_backlog/_archived/` 不可变历史链接**：挪动或删旧文件必须在 `checks/lib/shared-markdown.ts` 登记 `ARCHIVED_MOVED_PATHS`。

**已验证安全的工具链面**：`tsconfig.build.json`（`src/**/*.ts`）、`tools/build/build-plugin.ts`（递归清理与嵌套 `moduleKey`）、`tools/build/build-dist.ts`（递归 `cpSync`）、`code-invariants.ts`（正则 `/^packages\/[^/]+\/src\/engine\//`）、`packages/dsh-deals-companion-template`（零编译期 `src/` 耦合）。

**若未来触发 Candidate 1 的最小安全顺序（Trigger-Gated 蓝图）**：Phase 0 先消除那 2 处源码 grep（改用引擎导出的 `BUILTIN_CLAUSE_KEYS`）并在 fresh 会话跑 `Design It Twice` → Phase 1 用 Facade/Strangler 渐进迁移，绝不一次性大挪目录。

---

## 6. 实验四：反缓存（Anti-Cache）与 1 跳强触发指针审计

| 文件 | 改造前（行 / 字节 / maxLine） | 改造后（行 / 字节 / maxLine） | 具体变动 |
|---|---|---|---|
| [AGENTS.md](../../../../AGENTS.md) | `44L / 4,974B / 461` | `44L / 5,018B / 461` | 在 `## 先读什么` 补齐 1 跳 `docs/GLOSSARY.md` 强指针 |
| [src/engine/AGENTS.md](../../../../packages/dsh-deals-butler/src/engine/AGENTS.md) | `23L / 4,484B / 1,176` | `22L / 2,644B / 359` | 剔除重复 `ARCHITECTURE.md`「同一事实一个 owner」的 1,176 字符长行缓存（字节 `-41%`，maxLine `-69%`） |
| [src/client/AGENTS.md](../../../../packages/dsh-deals-butler/src/client/AGENTS.md) | `20L / 3,789B / 521` | `19L / 2,749B / 351` | 剔除 V8.2/V9/Tab 明细缓存，保留硬约束与 1 跳指针（字节 `-27%`，maxLine `-33%`） |
| [src/tools/AGENTS.md](../../../../packages/dsh-deals-butler/src/tools/AGENTS.md) | `13L / 2,029B / 669` | `14L / 1,708B / 284` | 剔除 8 工具明细枚举缓存，保留边界规则与 1 跳指针（字节 `-16%`，maxLine `-58%`） |
| [checks/README.md](../../../../checks/README.md) | 含 3 处过期手工数字 | **清零过期缓存** | `53 条变异` → 指向 `current-verification.json`；`6 条 AST` → 指向 `INVARIANT_RULE_IDS`；`15 个既有批次命名白名单` → 指向 `LEGACY_BATCH_NAMED_TEST_FILES`；补 `module-boundaries.ts` 表格行与判据形状 |

**暂未改动项（留待下次文档同步批次）**：[docs/design/ARCHITECTURE.md](../../../../docs/design/ARCHITECTURE.md) 第 `161` 行仍残留旧文案 `带深色隔离顶栏`，因该文件受 `CONTRACT-TEST-MAP.md` SHA-256 指纹锁定且不在本次最小范围，仅登记于此而不静默改指纹。

---

## 7. 明确拒绝 / 忽略项（含硬约束依据）

1. **`dependency-cruiser` + `.dependency-cruiser.cjs`**：违反本仓 TypeScript-only（`checks/rules/repo-layout.ts` 拒收 `.cjs`）与最小依赖原则；零依赖 TS AST `module-boundaries.ts` 已完整覆盖且复用 `checks/lib/module-specifiers.ts`。
2. **根目录 `CODING_STANDARDS.md`**：会与现有 [CHARTER.md](../../../../CHARTER.md) 与 [RULE-ENFORCER-MAP.md](../../../../docs/verification/RULE-ENFORCER-MAP.md) 构成第二事实源（影子规范）。
3. **`docs/adr/`**：`checks/rules/repo-layout.ts:166` 明确禁止（`docs/adr` 已迁移为 DSH 原生 `notes/`）。
4. **根目录 `GLOSSARY.md` / `GLOSSARY-MAP.md`**：`checks/rules/repo-layout.ts:144` 明确禁止根目录旧 `GLOSSARY.md`（正本在 [docs/GLOSSARY.md](../../../../docs/GLOSSARY.md)）；本仓是单一业务上下文，无需提前拆 `GLOSSARY-MAP.md`。
5. **一次性大迁徙至 `src/packages/<domain>/`**：违背 YAGNI（参考仓自己也禁止对冷代码搞架构洁癖），且会打碎 152 个测试文件的导入路径并干扰打包器与 `exports`。
6. **回溯删除既有 `tests/engine/` 单测**：`Replace, Don't Layer` 仅适用于某个模块簇真正完成合并深化、且新公开入口测试已覆盖同等行为之后；目前无重构就没有替换前提。
7. **为 `src/engine/` 抽投机性 FS Port**：按 `deepening.md` 自身规则，纯计算（In-process）与本地替身（Local-substitutable，如临时目录）属于零 Port 区，禁止预支抽象；真正跨边界的 `workflow-runner.ts`（`SubagentActivationLike`）与 `connector-model.ts` 已使用具名 SDK-style Port。

---

## 8. 终局归档结语

- **已全部落地**：破环（5 环 + `engine -> tools` + `tools -> probes`）、客户端瘦身（`-126.8 KiB`）、零依赖 7 规则 TS AST `module-boundaries.ts`（含 7 条 `gate-negative` 变异）、5 项对抗性兼容性自审加固、反缓存文档清理、**Candidate 3**（`tools/test/xlsx-builder.ts` + Rule 7 `tests-folder-is-private`）与 **Candidate 4**（`_backlog/methods/README.md` 1 行触发导引）。
- **已转触发登记**：**Candidate 1**（73 文件、7 类硬耦合地雷）写入 [triggers.md](../../../triggers.md)，等 V0.2 M3 或下一条触及内核的真实 Spec 到来时按 Phase 0 蓝图启动。
- **已明确放弃**：**Candidate 2**（72 文件、0 B 体积收益）及第 7 节所列 7 项冲突/负 ROI 方案。
- 本研究题已完成全部处置并归档至 `_backlog/_archived/research/deep-modules-and-layout-adoption/`（`status: 已定性`）。
