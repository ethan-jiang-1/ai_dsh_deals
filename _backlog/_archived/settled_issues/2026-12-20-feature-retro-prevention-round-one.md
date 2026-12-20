---
status: 已结
opened: 2026-12-20
---

# Feature 防逃逸 II：第一轮 67-bug Retro 的测试资产、门禁与流程

> 立卡：2026-12-20 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [本卡落地记录](#落地记录)

**问题与期望结果：** 2026-12-20 第一轮深度 bug 猎取在全绿门禁下又发现 67 张卡（P0 1 / P1 12 / P2 54），全部修复后写下 [第一轮 Retro](../research/bug-hunt-round-one-retro/README.md)。Retro 指出的最大漏点是「真实边界被假边界代替」与「门禁只查形状」：`probe:harness` 只看 preset 根 scope 的工具、`probe:overlay` 只看 `--dump-config` 文本、跨出口事实靠手写断言、一次性的边界/属性脚本没有进测试资产。期望：把这些教训变成今后会自己变红的资产与门禁，而不是下一轮 Retro 再手写一遍。
**当前情况：** 67 张 bug 已修复归档，但 Retro 的 9 条预防候选仍只在 research；上一轮 Feature 防逃逸已建的合同账/边界表/状态门只有页面 fixture 和形状检查。用户 2026-12-20 明确要求「出 issue，然后落地，不论是测试资产、流程、门禁」。
**已拍板（2026-12-20）：** 用户直派并由 goal 推动，授权按本仓流程落这一轮预防项；范围限测试资产、门禁、流程和相应文档/夹具，不改 `presets/*.patch.yml`、不新建 schedule/共享 profile、不引外部依赖。
**下一步：** 按「落地记录」推进；完成后逐条验收并归档。

## 已知与未决

- **输入：** [第一轮 Retro 材料](../research/bug-hunt-round-one-retro/2026-12-20-bug-hunt-round-one-retro.md)；[上一轮 Feature 防逃逸](2026-12-19-feature-escape-prevention.md) 与 [上一轮 Retro 回访](../research/bug-hunt-round-one-retro/README.md)。
- **已证缺口（本轮修复时的证据）：** `probe:harness` 在 `probe:harness` 的 preset-scope `TOOL_PROBE` 上绿，却漏掉 child agent scope 的 `ctx.tools.restrict`（BUG-025 P0）；`probe:overlay` 的 `--dump-config` 不校验 `llm-*` Config schema（BUG-026）；`checks/contract-map.ts` 曾接受 README 链接、空行为列、散文命令（BUG-079）；`probe:page:states` 的 4 个 fixture 不覆盖客户端刷新状态（BUG-058/060/062）。
- **历史 Agent Note 与否决边界核对：** 无既有 Note 否定这些预防项；`notes/` 只在本轮留下代码/测试/文档解释不了的持久决定理由，不为机械修复写 Note。
- **不做的外延：** 不追求覆盖率百分比；不改已归档 bug 的结论；不把 `tests/repro` 的历史脚本重新当门禁。

## 方案与取舍

- **真实 DSH 边界（最高杠杆）：** 不新建一套 fake host。扩展已有 `probe:harness` 的临时 probe 插件，通过 `ctx.agentPresets.mount()` 建一个真实 deals agent，读取 `agent.ctx.tools.getAll(agent)` 的模型可见工具集合并与 14 项必需工具/禁项对照；扩展 `probe:overlay`，用安装版 DSH 的 `Config` schema 校验 `llm-deepseek`/`llm-pi-ai` 生成配置（providers/apiKeyEnv/models）。两者保持在隔离 `DSH_HOME`，不触真实模型/凭据。
- **跨出口投影 oracle：** 从 `runOverview`/`buildHomeSnapshot` 的实际返回递归收集每个列表的稳定的标识字段与证据对象，逐条断言它们出现在 `renderOverview` 的模型可见文本中；先覆盖本轮修过的 collections items、reconciliation、gap deals、weekly changes、collections evidence。删掉任一输出分支必须红，不靠手写 5 条样例。
- **可执行属性/差分套件：** 以固定种子的确定性生成器写 node:test（不引外部依赖）：CSV↔xlsx 同值对拍、报价求解器的最低可行价与 p−1 不满足、金额/比例溢出的边界邻居、原型键/空白等输入。把本轮一次性 oracle 脚本收口为永久测试，而不是再把 repro 当 guard。
- **门禁变异反例：** 在 `checks/gate-negative.ts` 增加 contract-map 的「doc README 当证据」、空行为列/散文命令、module specifier 注释 import、已结 issue 缺少落地记录等本轮的典型绕过；新增规则没有 mutation 不算 guard。
- **客户端状态机协议：** 把新增的 `tests/helpers/client-hooks.ts` 写成测试资产约定：有状态 client 组件需覆盖 initial、refresh 同 id、edit→revert、reset、抽屉 open/close；在 `tests/README.md` 与 `tests/AGENTS.md` 写明，并让本轮已有 5 条有状态测试作为 first use。`tests/AGENTS.md` 有 80 行上限，写一行路由即可，细节进 README。
- **流程：** 这张 Feature 的反例走查由非实现者子 agent 做（不把自审写成通过）；Retro 题名页的「产出的卡」改为本卡，收口时回填结论与归档。不新建 Agent Note。
- **不做：** 不引入 Playwright/vitest 等新依赖；不在 `probe:harness` 里起 Chrome 或真实模型；不改 `presets/*.patch.yml`；不把 `tests/repro` 重新接进 `pnpm test`（历史红证据，不是 keyless）。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 本轮不新增合同条款；把「真实 DSH 边界」「跨出口投影」写入已有验证资产，并同步 VERIFICATION/CONTRACT-TEST-MAP 的验证面说明（若合同/合同账有改，重算指纹）。 |
| 状态 | 客户端状态机协议补入 tests / helper；真实 harness 增加 agent-created 的工具体；blocked/unknown 路径仍按既有合同。 |
| 边界 | 确定性属性和边界邻接测试：求解器最小价、溢出、CSV↔xlsx 差分、原型键；新的边界回填边界台账（若合同账改动）。 |
| 多出口 | 跨出口投影 oracle 从 snapshot/overview 实际数组递归到 render 文本；缺出口或漏 collection 必须红。 |
| 信任边界 | 真实 DSH probe 保持临时 `DSH_HOME`，不读/写 ~/.dsh；overlay Config 只读 schema，不写 profile；路径守卫不回退。 |
| 漂移 | 改 `probe:harness` 的期望工具集、`package.json` 的 check:runtime 接线时同步测试 pin；Retro 题名页与 `产出的卡` 回填；文档计数用最终值或生成。 |

## 验收标准

1. **真实 DSH 边界进常驻门禁。** `probe:harness` 在隔离 home 中建真实 deals agent 并断言 `agent.ctx.tools.getAll(agent)` 含 14 项必需工具、无禁项；`probe:overlay` 用真实 DSH `Config` schema 断言 `llm-deepseek`（apiKeyEnv/models）和 `llm-pi-ai`（providers/models）生效。两条都可被旧实现（preset-scope restrict、apiKey/model 旧字段）变红，并已接入 `check:full`。
2. **跨出口投影 oracle。** 新增递归投影 oracle 测试：对 `runOverview` 实际返回的 collections.items、collections.reconciliation.items、gapCoverage.deals、weekOverWeek.changes 的稳定标识与证据，断言 render 文本逐条出现；删掉任一输出分支时测试变红。
3. **可执行边界/属性套件。** 新增确定性 node:test：CSV↔xlsx 同值对拍、报价求解器最低可行价/舍入邻居/溢出、金额/比例边界和原型键输入；无外部依赖，固定种子可重复。
4. **门禁 mutation 扩面。** `pnpm gate:negative` 至少新增上一轮四类典型绕过的 mutation：contract-map 用文档链接当证据/空行为列、moduleSpecifier 注释 import、已结 issue 无落地记录；`pnpm gate:negative` 全过。
5. **客户端状态机测试协议。** `tests/README.md` 与 `tests/AGENTS.md` 写明有状态 client 的状态转移测试要求与 `tests/helpers/client-hooks.ts` 的复用方式；本轮已有状态测试作为实例，后续组件可照做。
6. **流程与回访。** 本卡有非实现者填写的 `## 反例走查`；Retro 题名页 `产出的卡` 链到本卡并在归档时回填结论；成功落地后本卡与相关索引/ROADMAP/VERIFICATION 同步。
7. **验证面。** `pnpm check`、`pnpm gate:negative`、`pnpm probe:harness`、`pnpm probe:overlay` 与 `pnpm check:full`（若环境允许）通过；未验证边界如实写。

## 落地记录

**开工：** 2026-12-20。范围：真实 DSH 边界探针、跨出口投影 oracle、确定性属性/差分测试资产、门禁 mutation、客户端状态机协议、流程与文档回填。预期触及：`probes/harness-smoke.ts`、`probes/harness-preset-probe/index.ts`、`probes/overlay-dump-smoke.ts`、`tests/`（新契约/属性测试与 helper 文档）、`checks/gate-negative.ts`、`tests/README.md`、`tests/AGENTS.md`、`docs/verification/`、`_backlog/research/bug-hunt-round-one-retro/README.md`、`docs/product/ROADMAP.md`。

**红：** 实现新断言时先见失败，再补实现：
- 添加真实 agent 工具等待后、实现探针插件前：`pnpm probe:harness` → exit 1，`等待 real deals agent tool visibility 超时（60000ms）`。
- 临时把 `generateCordisOverlayYaml` 回退到旧 `apiKey`/`model` 字段：`node probes/overlay-dump-smoke.ts` → exit 1，`schema probe: llm-deepseek models missing deepseek-chat`；只删 deepseek 的 `apiKeyEnv` 生成行保留 `models` → exit 1，`... is DEEPSEEK_API_KEY instead of CUSTOM_DS_KEY`；恢复后 exit 0。
- 临时让 `renderOverview` 的 `collections.items`、`gapCoverage.deals`、`collections.reconciliation.items`、`weekOverWeek.changes` 任一渲染分支为空：`node --test tests/engine/projection-coverage.contract.test.ts` → exit 1（如 `.collections.items row ["HT-2026-041","华辰集团"] is missing from renderOverview`）；恢复后 exit 0。
- `property-boundary-guards` 初版差分对空白单元格立即 exit 1（`round 0 headers`）；据此把生成输入收紧为语义等价值并保留边界/溢出/原型键用例。

**变更：**
- 真实 DSH 边界：`probes/harness-preset-probe/index.ts` 用 `ctx.agents.create` + `ctx.agentPresets.mount(agentCtx,'deals')` 建真实 deals agent 并打印 `agent.ctx.tools.getAll(agent)`；`probes/harness-smoke.ts` 等待并断言真实 agent 的 14 项必需工具/禁项（已接入既有 `probe:harness` 与 `check:runtime`）。`probes/overlay-dump-smoke.ts` 动态加载安装版 `llm-pi-ai` / `llm-deepseek-api-key` 的 Config，断言 provider、apiKeyEnv、models、pi-ai baseURL；夹具用非默认 `CUSTOM_DS_KEY` / `CUSTOM_GATEWAY_KEY`。
- 跨出口 oracle：新增 `tests/engine/projection-coverage.contract.test.ts`，递归发现 `runOverview` 所有 evidence-backed 记录组，要求每条记录的全部稳定标识与自身 evidence files 出现在同一个 4 行渲染块；不再允许全文任意命中。覆盖 gap deals、weekly changes、collections.items，并以专门夹具覆盖 collections.reconciliation.items。
- 属性/差分：新增 `tests/engine/property-boundary-guards.contract.test.ts`，固定种子 20 轮 CSV↔xlsx 同值对拍、80 轮求解器最低可行价/p−1 不满足/溢出、BUG-051 固定非单调 case、金额/百分比安全整数边界、原型键阶段回归。
- 门禁：`checks/gate-negative.ts` 新增 4 个临时副本 mutation：合同账用 tests/README 当证据、合同账行为列为空、moduleSpecifier 注释动态 import、已结 issue 无落地记录。
- 流程：`tests/README.md` / `tests/AGENTS.md` 写明有状态 client 的 `client-hooks` 测试协议（`mount()` 返回的 `root.act()`/`setProps()`/`rerender()`/`unmount()`），示例改为 059/060/062 并说明 reset/close 尚无示例；`tests/helpers/client-hooks.ts` 注释说明 harness 不渲染嵌套函数组件，需 `element.type(props)`。
- 文档：`docs/verification/VERIFICATION.md`、`probes/README.md`、`docs/operations/OPERATIONS.md`、`README.md`、`docs/verification/CONTRACT-TEST-MAP.md`、`_backlog/_archived/research/bug-hunt-round-one-retro/README.md`、`docs/product/ROADMAP.md` 与 issue 索引同步；合同指纹重算。

**逐条验收：**

| 验收标准 | 结果 | 证据 |
|---|---|---|
| 1 真实 DSH 边界进常驻门禁 | pass | `pnpm probe:harness` exit 0：preset scope 与真实 agent 都含 14 项工具；reviewer 在 /tmp 副本把 preset-scope restrict 重新加上后 `probe:harness` exit 1（`cua_run_code` 缺 deals_scan）。`pnpm probe:overlay` exit 0：旧 apiKey/model 与仅删 apiKeyEnv 的 mutation 均 exit 1。 |
| 2 跨出口投影 oracle | pass | `node --test tests/engine/projection-coverage.contract.test.ts` exit 0（2 tests）；reviewer 在 /tmp 副本删 4 个渲染分支逐一 exit 1；递归覆盖所有 evidence-backed 组。 |
| 3 可执行边界/属性套件 | pass | `node --test tests/engine/property-boundary-guards.contract.test.ts` exit 0（4 tests；20 轮差分 + 80 轮求解器）；reviewer 删最低价 refine 循环、求解器 +1 分、`toSafeNumber` 边界变异均 exit 1。 |
| 4 门禁 mutation 扩面 | pass | `pnpm gate:negative` exit 0、16 条全过；4 条新 mutation 均断言了期望消息（doc README 证据、空行为列、注释 import、无落地记录）。 |
| 5 客户端状态机测试协议 | pass | `tests/README.md`、`tests/AGENTS.md` 写明协议；`tests/helpers/client-hooks.ts` API 说明；059/060/062 实例 + reset/close 未示例的边界已写明。 |
| 6 流程与回访 | pass | `## 反例走查` 由非实现者 adversarial-verifier-retro 填写（首轮 3 项 fail → 修 → 复审通过）；Retro 题名页 `产出的卡` 已链本卡，收口同步索引并归档。 |
| 7 验证面 | pass | `pnpm check` exit 0（265 tests、verify ok、gate-negative 16）；`pnpm check:full` exit 0（harness/page/page-states/v2/overlay/schedule/dist）。 |

**验证命令：**
- `pnpm check` → exit 0：265 项测试全绿，verify 与 gate-negative 通过。
- `pnpm check:full` → exit 0：probe:harness、probe:page、probe:page:states、probe:v2、probe:overlay、probe:schedule、probe:dist 全通过。
- `node --test tests/engine/projection-coverage.contract.test.ts tests/engine/property-boundary-guards.contract.test.ts` → exit 0，6 tests。
- `pnpm probe:harness` → exit 0（真实 deals agent 工具集）；`pnpm probe:overlay` → exit 0（Config schema）；`pnpm gate:negative` → exit 0（16 cases）。
- 反例走查 mutation 均在 `/tmp` 副本进行并已删除；原仓库未用 mutation 污染验证。

审查：通过 — 2026-12-20 adversarial-verifier-retro（非实现者子 agent）逐项审查：首轮 3 项 fail（投影 oracle 过宽、deepseek apiKeyEnv 断言空转、README API 措辞不一致）已修并复审通过；4 个输出分支删除、BUG-051 固定 case 与 2 个 overlay 删除 mutation 均能红。

**未验证边界：**
- `probe:harness` 只读 `agent.ctx.tools.getAll(agent)`，不发真实模型请求；已核对 DSH 的 ToolStep.capture 与 systemPrompt.tools 共用同一 `getAll(agent)`，若未来在请求组装/provider 层再过滤，探针抓不到。
- `probe:overlay` 依赖 `which dsh` 解析安装目录内部 `node_modules` 的固定路径；换安装布局会 fail loud，但没做可移植性验证。
- 投影 oracle 目前覆盖 `runOverview` 的 evidence-backed 组，不含 `runHealth`/`runQuotes`；同标识两行（如 collections.items 两条 `HT-2026-041 华辰集团`）若只删一条，4 行块仍可由另一条满足，未断言金额等行级区分字段。
- 属性差分不覆盖空白行/空单元格（CSV 与 xlsx 的语义差异）；固定随机种子只证明该生成的 20/80 轮。
- 没有真实模型/真实业务数据/人工浏览器视觉验收；`check:full` 的页面探针只证明可打开与现有渲染。

```json issue-evidence
{
  "changes": ["probes/harness-preset-probe/index.ts", "probes/harness-smoke.ts", "probes/overlay-dump-smoke.ts", "tests/engine/projection-coverage.contract.test.ts", "tests/engine/property-boundary-guards.contract.test.ts", "checks/gate-negative.ts", "tests/README.md", "tests/AGENTS.md", "tests/helpers/client-hooks.ts", "docs/verification/VERIFICATION.md", "docs/verification/CONTRACT-TEST-MAP.md", "docs/operations/OPERATIONS.md", "probes/README.md", "docs/product/ROADMAP.md"],
  "criteria": [
    { "criterion": "真实 DSH 边界进常驻门禁（真实 deals agent 工具面 + overlay Config schema）", "result": "pass", "evidence": "pnpm probe:harness; pnpm probe:overlay; /tmp preset-scope restrict 与旧 apiKey/model mutation exit 1" },
    { "criterion": "跨出口投影 oracle 逐条块断言并能被删分支变红", "result": "pass", "evidence": "node --test tests/engine/projection-coverage.contract.test.ts; 4 个分支删除均 exit 1" },
    { "criterion": "可执行边界/属性套件", "result": "pass", "evidence": "node --test tests/engine/property-boundary-guards.contract.test.ts; 4 tests 全绿" },
    { "criterion": "门禁 mutation 扩面", "result": "pass", "evidence": "pnpm gate:negative → 16 cases, exit 0" },
    { "criterion": "客户端状态机测试协议入 tests 文档", "result": "pass", "evidence": "tests/README.md / tests/AGENTS.md + client-hooks 注释" },
    { "criterion": "流程与回访（非实现者反例走查、Retro 产出的卡、索引归档）", "result": "pass", "evidence": "## 反例走查；Retro 题名页 产出的卡；归档索引与 ROADMAP 同步" },
    { "criterion": "验证面 pnpm check / check:full 通过", "result": "pass", "evidence": "pnpm check exit 0; pnpm check:full exit 0" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "pnpm probe:harness", "exit": 0 },
    { "command": "pnpm probe:overlay", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 }
  ],
  "unverified": ["probe:harness 不发真实模型请求，依赖 getAll(agent) 与 DSH tool capture 同源", "probe:overlay 依赖 which dsh 安装布局内部 node_modules 路径", "投影 oracle 未覆盖 runHealth/runQuotes，重复标识行只删一条可能不被抓", "属性差分不覆盖空白行/空单元格，种子固定", "无真实模型/真实业务数据/人工视觉验收"]
}
```

## 反例走查

**执行者：** adversarial-verifier-retro（非实现者子 agent，只读审查）｜**日期：** 2026-12-20

**命令：** `node --test tests/engine/projection-coverage.contract.test.ts tests/engine/property-boundary-guards.contract.test.ts`（exit 0，6/6）；`pnpm gate:negative`（exit 0，16 条）；`pnpm probe:harness`（exit 0，`AGENT_TOOL_PROBE` 14 项）；`node probes/overlay-dump-smoke.ts`（exit 0）。
**首轮发现（fail，已修）：** （1）投影 oracle 的逐条断言只在全文找标签/证据文件：删 `collections.reconciliation` 或 `gapCoverage.deals` 渲染分支仍 exit 0；也漏了递归组全覆盖守卫。（2）overlay 的 deepseek `apiKeyEnv` 夹具用了 schema 默认值 `DEEPSEEK_API_KEY`，只删生成器 apiKeyEnv 仍 exit 0；pi-ai baseURL 未断言。（3）tests/README 把 `mount()` 返回的 `act`/`setProps` 写成 helper 导出，实例名过宽。
**修后复审（结果）：** 三项均关闭。`/tmp` 副本：删 `collections.items` / `collections.reconciliation` / `gapCoverage.deals` / `weekOverWeek.changes` 任一分支 → exit 1；删求解器最低价 refine 循环 → exit 1（BUG-051 固定 case 命中）；求解器 +1 分 / `toSafeNumber` 边界 → exit 1；overlay 回退旧 `apiKey`/`model` → exit 1，只删 deepseek `apiKeyEnv` → exit 1；preset-scope 重新加 `ctx.tools.restrict({ allow: [] })`（BUG-025）→ `probe:harness` exit 1（缺 `deals_scan`，只看 `cua_run_code`）。
**发现（未覆盖，非阻塞）：** `runHealth`/`runQuotes` 的 evidence-backed 数组不在本次 oracle；`collections.items` 两条同标识行只删一条仍可能由另一条满足（未断言金额区分字段）；差分不覆盖空白行/空单元格；`probe:harness` 不发真实模型请求，只读与 DSH ToolStep 同源的 `getAll(agent)`；`probe:overlay` 依赖 `which dsh` 安装布局。
**未覆盖：** 未重跑 `pnpm check`/`check:full`/真实页面（以 lead 记录为准）；真实业务数据与人工视觉未验。

## 关闭条件

全部验收标准为 `pass`（不能是 blocked/fail）；`pnpm check` 与对应探针全绿；反例走查由非实现者填写且有未覆盖边界；落地记录含 `json issue-evidence` 与 `审查：` 行；卡内 `去向` 指向有效载体；归档时同步活跃 issue 索引、归档索引与 ROADMAP。
