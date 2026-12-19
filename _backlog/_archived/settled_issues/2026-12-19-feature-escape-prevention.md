---
status: 已结
opened: 2026-12-19
---

# Feature 防逃逸：把 24-bug Retro 变成测试资产、门禁与流程

> 立卡：2026-12-19 ｜ 状态：已结 ｜ 类型：Feature ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — 本卡「落地记录」、[合同—测试追踪账](../../../docs/verification/CONTRACT-TEST-MAP.md)、[Retro 方法](../../methods/retro.md) 与 [Feature 防逃逸 Agent Note](../../../notes/implemented/process/2026-12-19-feature-escape-prevention.md)

**问题与期望结果：** 2026-12-18 的探索性测试在 `pnpm check`（当时 114 项测试）和 `probe:harness` / `probe:page` / `probe:schedule` 全绿时发现了 24 个缺陷（P1 4 / P2 20），没有一个由既有门禁当场抓住。24 张 bug 卡各自写「同一机制第 1 次」，跨卡聚类只有 6 类逃逸机制（[Retro 材料](../research/bug-batch-retro/2026-12-18-bug-batch-retro.md)）。用户 2026-12-19 要求：这份一直没接上的 Retro 要 raise 到 issue，认真琢磨历史上出现的问题，再决定今后测试资产、gate 与流程怎么做，避免再次「一个 feature 下去一大堆 bug」。期望：下一次 Feature 落地前，合同、状态、边界、多出口、信任边界与漂移都有可查的资产和会红的检查；逃逸类复发能被统计并在下一轮 Retro 被回访。
**当前情况：** 24 张 bug 已全部修复并归档；Retro 的 6 项预防建议停在 research，[题名页](../research/bug-batch-retro/README.md) 的「产出的卡」一直是 `—`，没有消费者接住它。之后 `b3fcdbc` 补了部分底座：[合同—测试追踪账](../../../docs/verification/CONTRACT-TEST-MAP.md)（17 行，`verify` 只查链接、最少 12 行、四份合同被覆盖）、边界输入台账与页面状态表（同文件）、严格 TS、dist 探针。仍未做：条款级合同账、非 demo 状态门禁、边界台账的机器约束、同一事实一个 owner 的结构规则、Feature 收口前的独立反例走查、Retro 建议的回访。本轮只立卡，不改这些资产。
**已拍板（2026-12-19）：** 用户要求按本仓流程推动落地。按卡内建议顺序做三层；独立反例走查作为 opened ≥ 2026-12-19 的已结 issue 卡硬门（不按类型字面豁免）；不拆卡，留本卡分批落地；本卡自身作为 pilot。改门禁/验收合同的授权随本次落地。
**下一步：** 按「落地记录」推进；完成后逐条验收并归档。

## 已知与未决

- **历史输入与口径：** [24 张已修卡索引](../fixed_bugs/README.md)；P1 4（BUG-001–004）/ P2 20；来源 contract 17、e2e 4、audit 1、toolchain 2，runtime 0、gate 0。发现前基线 `pnpm check` 114 项、探针全绿；修复后 151 项。本轮不改写已归档 bug 的证据。
- **历史 Agent Note 与否决边界核对：** [CHARTER](../../../CHARTER.md) 要求先红后绿、测试写行为与类级守卫；[class-level-guards](../../methods/class-level-guards.md) 要求邻接变体；[validation-design](../../methods/validation-design.md) 要求验收写清输入/状态；[retro](../../methods/retro.md) 要求每类一个具体动作。没有既有 Note 否决这些建议。缺口不是规则不存在，而是规则在 **bug 出现之后** 才用：feature 开工前没有逃逸面枚举，收口前没有独立反例走查。
- **24 张卡的共同盲点：** 每张都写「同一机制第 1 次」，把跨卡重复的 6 类机制记成了 24 个首次；现有 `bug:stats` 只按来源/严重级统计，不能按逃逸类汇总。
- **相关：** [验证记录](../../../docs/verification/VERIFICATION.md) · [合同—测试追踪账](../../../docs/verification/CONTRACT-TEST-MAP.md) · [triggers](../../triggers.md)

## 为什么全绿还会漏：五条具体原因

1. **合同条款写对了，但没有「哪句话 → 哪个断言」的账。** 24 例里 17 例来源是 contract。`DATA-CONTRACT` / `EVIDENCE` 已经写了 allowlist、重复 ID 首行胜出、表头前空行跳过等条款，测试却围着实现举例，没有逐句对照；`verify` 当时只查卡片/文件形状。
2. **状态与边界是从实现分支来的，不是从合同的可证伪面来的。** 测试覆盖了「能读」和「首次失败」，没枚举「目录存在但没有可读表」「空态后再刷新失败」「有快照但商机表缺失」「零分母且固定成本为零」「四位年份带前导零」等组合与退化。B 类 4 例、C 类 4 例都从这些空档漏过。
3. **同一事实有多个出口，测试只钉了一个。** 写快照与读快照的重复 ID 规则、xlsx 工作表名、目标价/底线价、`check` 与 `inspect` 的摘录校验各走一条分支；每个出口单独看都合理，跨出口却给出不同事实。没有「同一事实一个 owner」的结构规则，也没有读=写、引擎=证据、抽屉=首屏的等价断言。
4. **门禁绿的是形状，不是语义。** `verify` 查文件、链接、状态机；`probe:page` 只走 demo 数据；`gate:negative` 只证明已有门禁会拒绝合成违规，不证明某条合同条款有断言。没有负控回答「删掉这条断言，哪个检查会红？」。
5. **Feature 的完成定义里没有「独立地试着弄坏它」，Retro 也没有主人。** 24 个 bug 是功能全绿后由另一次探索性测试发现的；此前的红绿、验收与审查都由实现方沿自己的实现路径完成。审查看「实现是否符合设计」，没人拿合同、状态表和边界表去问「它在什么输入下会错」。Retro 方法又写「若只是建议，留在 research 并标明」，于是 6 项建议没有卡、没有 owner，停到今天。

## 方案与取舍

### 1. 测试资产：Feature 开工时就交的表

一张 Feature 的「逃逸面清单」，把六类逃逸变成六个必答格；每格要么有测试证据，要么写明「人工/未验证 + 原因」：

| 逃逸面 | 开工时要回答 | 收口证据 |
|---|---|---|
| 合同 | 新增/修改了哪句规范？锚点在哪？ | 合同—测试账行 → 断言/命令 |
| 状态 | 有/缺/空/不可读/stale/失败后重试 各是什么出口？ | 状态矩阵行 → 测试或真实页面 fixture |
| 边界 | 0/负/阈值邻接/溢出/前导零/坏格式/符号链接？ | 边界台账行 → 确定性断言 |
| 多出口 | 同一事实还在哪里推导？谁是 owner？ | owner helper + 跨出口等价断言 |
| 信任边界 | allowlist？realpath？绝对路径/符号链接？ | 否定用例 |
| 漂移 | 哪句旧文档/生成物/计数会过期？ | 回扫与生成物比对 |

- **合同→测试账升到条款级。** 现在 `CONTRACT-TEST-MAP.md` 的 17 行只到「某份合同 ↔ 某些测试文件」；升级为每行一个带 anchor 的规范句 → 测试名/命令，不能证明的写「未覆盖 + 原因」；合同改动必须同改账。已有底座，不重做。
- **状态矩阵用现成 fixture 接进门。** [page-inspect](../../../probes/page-inspect.ts) 已有 empty-dir / missing-dir / missing-opportunities / missing-quotes / demo；`pnpm probe:page` 现在只跑 demo。把至少缺表、空目录两个 fixture 变成固定门，SSR 与真实页面两层留证据。
- **边界输入台账。** 金额、日期/季度、xlsx、CSV、路径 containment 各一行：0、负、阈值邻接、溢出、无解、前导零、坏格式、符号链接。用确定性穷举/round-trip，不引外部依赖；发现的边界回填表。
- **同一事实一个 owner。** 在 engine/client 的结构规则里列出 owner helper（重复 ID 首行、表名/工作表名、日期季度 label、证据 verified、目标价/底线价……）；新出口必须复用或给出引用；跨出口加等价断言（读=写、引擎=证据、抽屉=首屏）。
- **fail-closed 与生成物。** 来源/路径一律 allowlist + realpath；每接受一个合法形状配一个相邻否定形状（规则文件、工作区内绝对路径、符号链接、旧模板）；生成 README/计数从源生成并由门禁比对；功能落地时回扫旧文档的「未实现/旧路径」。读边界守卫、`probe:dist` 是已有底座。

### 2. 门禁：让资产不只是文档

- **账要有可红的形状。** `verify` 检查合同账每行有合同 anchor（不只是一个文件链接）、有断言或「未覆盖 + 原因」；合同文件改了账没改 → 红。`checks/contract-map.ts` 现在只查行数、四份合同被链接、目标存在，**不证明条款覆盖**。
- **非 demo 状态进门。** `probe:page` / `check:runtime` 固定跑缺表与空目录 fixture；去掉对应的状态处理，门必须先红。现在 `probe:page` 只有 demo。
- **每个新门禁要有负控。** 在 `gate:negative` 放合成违规（现有 7 个）；新类级断言至少一个邻接变体红。只证明「合法输入能过」不算门禁。
- **逃逸类进案卷。** bug 卡加结构化逃逸类（A–F 可扩）与是否复发；`bug:stats` 能按类汇总；同类复发触发 Retro。现在只有来源/严重级。
- **不做：** 行覆盖率百分比不作门；不是所有断言都进机器（纯模型行为仍走真实会话）；不加外部依赖。

### 3. 流程：Feature 收口前加一道独立的「试着弄坏它」

- **验收设计先写逃逸面。** [validation-design](../../methods/validation-design.md) 的状态表要包含状态矩阵与边界邻接，不是 happy path + 一个反例；按现有 behavior/class/input-state/signal/evidence-owner 写，开工前完成，不许实现后回填。
- **独立反例走查。** Feature 卡收口前，由非实现者（另一个 agent 或用户指定的人）拿合同 + 验收 + 逃逸面清单，在真实 harness/页面上尝试证伪；记录试过的输入/状态、命令、结果、发现、未覆盖。发现走 bug 通道；未解决的 P1/P2 不得 `已结`。这 24 例就是一次这样的走查发现的——把它变成固定动作。
- **完成定义。** gate 绿 + 逃逸面每格有证据或写明人工/未验证 + 独立走查记录 + 未解决的高风险项已被用户明示延后。绿不再等于做完。
- **Retro 回访。** 每条 Retro 建议当场得到 issue/bug/Note 或「不做 + 理由/触发」；研究题名页的「产出的卡」在有可执行建议时不能停在 `—`；下次 Retro 要列上次预防项的落地状态。把这条写回 [retro 方法](../../methods/retro.md)。本卡是这条的第一个实例。
- **触发：** 一批 ≥3 个缺陷、任何 P0/P1 逃过门禁、或同一逃逸类复发 → 30–60 分钟 Retro（[已有方法](../../methods/retro.md)）。

### 取舍与不做

- **只加测试 / 追覆盖率：** 17 例是合同已写对却无断言；覆盖率只说明代码被执行，不说明断言钉住合同。拒绝。
- **只加 review checklist：** 没有载体就会和这次一样停在 research；要有 issue、资产表和会红的门禁。
- **把六类全做成硬门：** 语义覆盖无法机器证明（断言是否真能变红靠负控和评审）；门禁只查「有账、有 anchor、有负控、有记录」，避免变成填表即通过。
- **每 bug 一篇 Agent Note / 每类一个 helper：** 机械修复由卡、测试、docs 承载；不新增 Note。
- **一次全量上：** 先选一张新 Feature 做 pilot，再回填 24 例的六类；把这次当验收样本。

### 建议顺序

1. **先做流程（最便宜、最直接对应 24 例）：** 逃逸面清单 + Feature 收口前独立反例走查，找一张新 Feature 试跑。
2. **再做资产：** 合同账升条款级、边界台账回填、状态矩阵补非 demo fixture。
3. **最后上门禁：** 把 1–2 变成可红检查（带 `gate:negative` 负控），加逃逸类统计与 Retro 回访。
4. **回访：** 下一次 Retro 看逃逸类数量与复发是否下降；不拿测试数量当成绩。

## 逃逸面清单

本卡自身是 pilot（opened 2026-12-19；类型改记 Feature：新门禁/流程改变可观察行为）。

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 新增「同一事实一个 owner」结构规则与六格方法；合同 anchor + 指纹门禁见 [合同—测试追踪账](../../../docs/verification/CONTRACT-TEST-MAP.md) 的 AR-05 与 [same-fact.contract.test.ts](../../../tests/engine/same-fact.contract.test.ts)。 |
| 状态 | 非 demo 页面状态：`missing-opportunities` 与 `empty-dir` 接进 `check:runtime` 的 [page-states.ts](../../../probes/page-states.ts)；SSR 状态断言在 [view-render.test.ts](../../../tests/client/view-render.test.ts)。 |
| 边界 | 边界台账每行有断言链接（[contract-map.ts](../../../checks/contract-map.ts) 检查）；合同指纹不匹配会红；`gate:negative` 有 anchor/指纹/无证据合成反例。 |
| 多出口 | 同一事实 owner 表在 [ARCHITECTURE.md](../../../docs/design/ARCHITECTURE.md#同一事实一个-owner)；快照写/读与 health 读的等价断言在 [same-fact.contract.test.ts](../../../tests/engine/same-fact.contract.test.ts)。 |
| 信任边界 | 不适用 — 本卡只改仓库内文档/门禁/探针，不新增数据路径、来源或准入边界。 |
| 漂移 | 合同正文变更未同步条款账/指纹会被拒；`VERIFICATION.md`、ROADMAP、issue/research 索引与 [retro 方法](../../methods/retro.md) 同变更更新。 |

## 验收标准

1. **逃逸面清单进流程。** 方法/模板写明六格；至少一张新 Feature 卡（pilot）按它填写，每格有测试证据或「人工/未验证 + 原因」。
2. **独立反例走查。** Feature 卡收口前有非实现者的走查记录（输入/状态、命令、结果、发现、未覆盖）；若选硬门，`verify` 拒绝缺记录的已结 Feature 卡；pilot 上真跑一次。
3. **合同账条款级。** `CONTRACT-TEST-MAP.md` 每行有合同 anchor 与断言/命令或「未覆盖 + 原因」；`checks/contract-map.ts` 检查这些形状；合同改了账未改会被拒，`gate:negative` 有反例。
4. **状态矩阵 gate。** `pnpm probe:page` / `check:runtime` 固定跑至少两个非 demo fixture（缺表、空目录）；去掉对应状态处理时门变红（有负控）。
5. **边界台账与单 owner。** 金额/日期/xlsx/CSV/路径边界台账每行有证据；至少一组跨出口等价断言（写=读、引擎=证据或首屏=抽屉）进测试；结构规则写明 owner helper。
6. **Retro 回访。** `retro.md` 写明每条建议必须有去向；研究题名页有产出的卡；下一次 Retro 能看到本次预防项的落地状态。
7. **验证面。** `pnpm check` 与对应探针通过；新门禁都有 `gate:negative` 合成违规；未验证边界写明（真实模型、人工视觉不冒充）。

## 落地记录

**开工：** 2026-12-19。范围：按用户授权落地三层防逃逸——escape-surface 方法/模板与 pilot、独立反例走查硬门、条款级合同—测试账 + 合同指纹、非 demo 状态矩阵探针、边界台账/单 owner 跨出口断言、Retro 回访与文档同步。预期触及：`_backlog/methods/`、`_backlog/issues/README.md`、`checks/contract-map.ts`、`checks/backlog.ts`、`checks/gate-negative.ts`、`probes/`、`tests/checks/`、`tests/engine/`、`docs/verification/`、`docs/design/ARCHITECTURE.md`、`docs/product/ROADMAP.md`、`_backlog/research/bug-batch-retro/README.md`。

**红：** 在临时副本把 `checks/contract-map.ts`、`checks/backlog.ts`、`package.json` 回退到 HEAD、保留新测试，`node --test tests/checks/contract-map.contract.test.ts tests/checks/backlog.test.ts tests/checks/page-states.contract.test.ts` → 25 项中 7 项失败、exit 1（anchor/指纹/边界台账/逃逸面硬门/状态门接线都还不存在）。独立反例走查又实测出 Task 类型改写绕过、只写 `x` 的章节通过、畸形 ID 行被静默跳过、目录链接当证据、围栏内假标题被当 anchor（见 `## 反例走查`）；这些反例已补成测试并转绿。

**变更：**

- 流程/模板：`_backlog/methods/escape-surface.md`（新）、`_backlog/methods/README.md`、`_backlog/methods/validation-design.md`、`_backlog/methods/retro.md`、`_backlog/issues/README.md`（模板、六格、硬门说明）。
- 合同账：`docs/verification/CONTRACT-TEST-MAP.md`（21 条条款级 anchor、边界台账证据、合同指纹）、`checks/contract-map.ts`（anchor/证据/指纹/边界台账/畸形行/围栏检查 + `--print-fingerprints`）。
- 硬门：`checks/backlog.ts`（opened ≥ 2026-12-19 的已结 issue 必须有六格清单 + 必填字段走查，不按类型豁免）、`checks/gate-negative.ts`（新增 5 个反例）、`tests/checks/backlog.test.ts`、`tests/checks/fixtures.ts`、`tests/checks/contract-map.contract.test.ts`、`tests/checks/page-states.contract.test.ts`。
- 状态门：`probes/page-states.ts`（新）、`probes/page-inspect.ts`（等加载完再断言）、`package.json`（`probe:page:states` 接进 `check:runtime`）。
- 单 owner：`docs/design/ARCHITECTURE.md`（同一事实一个 owner 表）、`packages/dsh-deals-butler/src/engine/AGENTS.md`、`tests/engine/same-fact.contract.test.ts`（快照写/读与 health 对重复商机一致）。
- 文档/回访：`docs/operations/OPERATIONS.md`、`README.md`、`probes/README.md`、`checks/README.md`、`_backlog/research/bug-batch-retro/README.md`（预防项回访表）、`notes/implemented/process/2026-12-19-feature-escape-prevention.md`（新 Agent Note）、`docs/product/ROADMAP.md`、`docs/verification/VERIFICATION.md`。

**逐条验收：**

| 验收标准 | 结果 | 证据 |
|---|---|---|
| 1 逃逸面清单进流程 | pass | [escape-surface 方法](../../methods/escape-surface.md) + issue 模板六格；本卡 `## 逃逸面清单` 六格已填（pilot） |
| 2 独立反例走查 | pass | 本卡 `## 反例走查`（独立子 agent，2026-12-19）；`checks/backlog.ts` 硬门 + `tests/checks/backlog.test.ts` + `gate-negative`（Task 卡缺项也被拒） |
| 3 合同账条款级 | pass | `node checks/contract-map.ts` → 21 条、0 problem；[contract-map 测试](../../../tests/checks/contract-map.contract.test.ts)；`gate-negative` 3 个合同反例 |
| 4 状态矩阵 gate | pass | `pnpm check:full` 里 `probe:page:states` 两个非 demo fixture 通过；[接线测试](../../../tests/checks/page-states.contract.test.ts)；手动负控见下 |
| 5 边界台账与单 owner | pass | 边界台账每行证据由 `checks/contract-map.ts` 检查；[same-fact 测试](../../../tests/engine/same-fact.contract.test.ts)；ARCHITECTURE 的 owner 表与 AR-05 |
| 6 Retro 回访 | pass | [retro 方法](../../methods/retro.md) 回访要求；[research 题名页](../research/bug-batch-retro/README.md) 的预防项回访表；产出的卡已链 |
| 7 验证面 | pass | `pnpm check`（176 tests、verify、12 个 gate-negative）与 `pnpm check:full` 通过；未验证边界见下 |

**手动负控（状态门）：** 在临时副本删掉 `quotesTableRead` 状态分支（把 `value?.quotesTableRead === false ? t('quoteTableMissing') : t('quoteNone')` 改成 `t('quoteNone')`），`node --test tests/client/bugfix.client.test.ts` → BUG-011 失败、exit 1；再在临时副本去掉 `weeklyChanges` 的 `opportunitiesTable.status !== 'read'` 守卫，`node --test --test-name-pattern='BUG-010' tests/engine/bugfix.contract.test.ts` → 1 fail、exit 1。两者证明去掉状态处理时既有测试会红；临时副本未改仓库文件。

**验证命令：**

- `node --test tests/checks/contract-map.contract.test.ts tests/checks/backlog.test.ts tests/checks/page-states.contract.test.ts tests/engine/same-fact.contract.test.ts` → 29 pass（修复后）；红见上。
- `node checks/contract-map.ts` → 21 clause row(s), 0 problem(s)。
- `pnpm check` → exit 0：176 tests、verify ok（16 notes、16 issues、24 bugs、13 methods、21 contract rows）、gate-negative 12 个反例。
- `pnpm check:full` → exit 0：harness / page / page-states（missing-opportunities + empty-dir）/ schedule / dist。
- `pnpm notes:verify` → 16 notes。

审查：通过 — 自审（2026-12-19；范围：合同账/指纹门禁、issue 逃逸面硬门、非 demo 状态门、单 owner 规则、Retro 回访）+ 独立反例走查（子 agent，2026-12-19；发现已修）。

**未验证边界：** 真实模型会话未跑；人工视觉/可用性、浅色/窄屏/键盘焦点未做；真实老板数据/工作簿/外部来源授权未验证；合同账与指纹只证明形状，不证明断言语义充分；状态门只固定 `missing-opportunities` 与 `empty-dir` 两个 fixture（`missing-quotes`/`missing-dir`/离线刷新未进门）；逃逸类统计/复发触发未实现。

```json issue-evidence
{
  "changes": [
    "_backlog/methods/escape-surface.md",
    "_backlog/methods/README.md",
    "_backlog/methods/validation-design.md",
    "_backlog/methods/retro.md",
    "_backlog/issues/README.md",
    "checks/contract-map.ts",
    "checks/backlog.ts",
    "checks/gate-negative.ts",
    "checks/README.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "docs/design/ARCHITECTURE.md",
    "docs/operations/OPERATIONS.md",
    "docs/product/ROADMAP.md",
    "docs/verification/VERIFICATION.md",
    "package.json",
    "probes/page-states.ts",
    "probes/page-inspect.ts",
    "probes/README.md",
    "tests/checks/contract-map.contract.test.ts",
    "tests/checks/backlog.test.ts",
    "tests/checks/fixtures.ts",
    "tests/checks/page-states.contract.test.ts",
    "tests/engine/same-fact.contract.test.ts",
    "packages/dsh-deals-butler/src/engine/AGENTS.md",
    "README.md",
    "notes/implemented/process/2026-12-19-feature-escape-prevention.md",
    "_backlog/_archived/research/README.md",
    "_backlog/_archived/research/bug-batch-retro/README.md",
    "_backlog/_archived/research/bug-batch-retro/2026-12-18-bug-batch-retro.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/_archived/settled_issues/2026-12-19-feature-escape-prevention.md",
    "_backlog/research/README.md"
  ],
  "criteria": [
    { "criterion": "逃逸面清单进流程", "result": "pass", "evidence": "escape-surface 方法 + issue 模板六格；本卡逃逸面清单六格已填（pilot）" },
    { "criterion": "独立反例走查", "result": "pass", "evidence": "本卡 ## 反例走查（独立子 agent）；checks/backlog.ts 硬门 + tests/checks/backlog.test.ts + gate-negative" },
    { "criterion": "合同账条款级", "result": "pass", "evidence": "node checks/contract-map.ts → 21 rows, 0 problems；contract-map.contract.test.ts；gate-negative 3 个合同反例" },
    { "criterion": "状态矩阵 gate", "result": "pass", "evidence": "pnpm check:full 里 probe:page:states 两个非 demo fixture 通过；page-states.contract.test.ts；手动负控 BUG-011 与 BUG-010 exit 1" },
    { "criterion": "边界台账与单 owner", "result": "pass", "evidence": "边界台账证据由 checks/contract-map.ts 检查；same-fact.contract.test.ts；ARCHITECTURE owner 表与 AR-05" },
    { "criterion": "Retro 回访", "result": "pass", "evidence": "retro 方法回访要求；research 题名页预防项回访表；产出的卡已链" },
    { "criterion": "验证面", "result": "pass", "evidence": "pnpm check 176 tests + verify + 12 gate-negative；pnpm check:full；未验证边界已写" }
  ],
  "gates": [
    { "command": "pnpm check", "exit": 0 },
    { "command": "pnpm check:full", "exit": 0 },
    { "command": "node checks/contract-map.ts", "exit": 0 },
    { "command": "pnpm probe:page:states", "exit": 0 },
    { "command": "pnpm notes:verify", "exit": 0 }
  ],
  "unverified": [
    "真实模型会话未跑；模型是否遵守新流程/措辞未验证",
    "人工视觉/可用性、浅色/窄屏/键盘焦点未做；page-states 只证明两个页面状态",
    "真实老板数据/工作簿/外部来源授权未验证",
    "合同账与指纹只证明形状，不证明断言语义充分；独立走查只覆盖本轮范围",
    "状态门只固定 missing-opportunities 与 empty-dir 两个 fixture；missing-quotes/missing-dir/离线刷新未进门",
    "逃逸类统计/复发触发未实现"
  ]
}
```

## 关闭条件

1–6 的验收在选定范围内成立，`pnpm check` 与对应探针绿，pilot 真跑过一次；未做的项写明理由与触发。若只采纳部分，未采纳项按「不做/以后做」写清并保留在卡上。本卡归档后，[bug-batch-retro 研究题](../research/bug-batch-retro/README.md) 无活跃消费者，按 research 规则归档（题名页补 `归档：` 行）。

## 反例走查

**执行者：** 独立子 agent `adversarial-walkthrough`（非实现者）；日期 2026-12-19。

**命令与试过的输入/状态：**

- 临时副本把已结 issue（opened 2026-12-19）的 `类型：Feature` 改成 `Task`/`未定` 并删两节 → 旧门禁 0 problem（类型字面绕过）；已修：现在按 opened 日期无条件要求，不按类型豁免，并加 `类型：Task` 的 gate-negative。
- 已结卡只写 `## 逃逸面清单`/`## 反例走查` 各一个 `x` → 旧门禁通过；已修：清单要六格（合同/状态/边界/多出口/信任边界/漂移），走查要执行者/命令/结果/发现/未覆盖，代码围栏里的假章节不算。
- 合同账：`dc-01` 畸形 ID 行被静默跳过、`tests/engine/` 目录链接被当证据、合同围栏内假标题能被当 anchor → 已修：畸形行报错、目标必须是文件、anchor 提取跳过围栏。
- `node checks/verify.ts` 曾因新 Note 指向未归档 research 而红 → 按归档流程搬移后复跑绿。
- 定向：`node --test tests/checks/contract-map.contract.test.ts tests/checks/backlog.test.ts tests/checks/page-states.contract.test.ts tests/engine/same-fact.contract.test.ts` → 29 pass；`node checks/contract-map.ts` → 21 rows、0 problem；`node checks/gate-negative.ts` → 12 条 ok。

**结果：** 原报告有 2 个 P1（类型字面绕过、Note 断链）与 4 个 P2（状态门缺自动负控、章节只查非空、合同账形状漏洞、VERIFICATION 未同步）；除状态门自动负控改为把已跑的手动负控写入本卡外，其余已修并补测试。实现方随后跑 `pnpm check`（176 tests）与 `pnpm check:full` 通过。

**发现：** 无未解决的 P0/P1/P2。合同账仍只证明形状，不证明断言语义；`hasCommand` 仍是启发式（本表目前只用测试链接，不依赖它）。

**未覆盖：** 子 agent 未跑真实浏览器/模型/长探针（实现方补跑）；未验证 21 条条款的断言语义是否充分；未对 same-fact 断言做反向变异；旧卡按日期豁免。
