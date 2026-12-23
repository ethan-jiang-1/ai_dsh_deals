---
topic: 第三轮 bug 猎取的可执行计划（RE-31 五武器 × RE-51 工匠契约 → 7 大风险表面）
intent: 给 lead 和 8 个只读猎取 lane 一份"打哪里、用什么武器、怎样才算可立卡"的作业单，并记下基线与停止条件。
---

# 第三轮 bug 猎取作业单（2026-12-22）

> 题名页：[README.md](README.md) ｜ 只报不修 ｜ 目标 ≥20 张可复现 P0/P1 ｜ 不凑数、不猜、不修

## 一、为什么是这些武器

读完 `20-deliverables-classics-dynamic/re-31` 与 `20-deliverables-classics-craft/re-51` 后，本轮只取与本仓匹配的六招，不搞工具横评：

1. **差分 / 蜕变（RE-31 Ch.02）**：同一事实在本仓有多个出口（`deals_overview` / `deals_health` / `deals_quote` / `deals_analyze_deal` / `deals_canvas` / `/deals-butler/snapshot` / client 文案），拿它们互拍；对输入做缩放/置换/加单/删行，看单调与守恒。差分只能告状，必须回到合同定罪。
2. **PBT 种子（Ch.03）**：用固定种子扫 `p-1/p/p+1`、0、负数、`Number.MAX_SAFE_INTEGER`、BigInt 边界、随机角色/批量/月数组合；不变量必须来自规格而不是照抄实现。
3. **Fuzz 畸形输入（Ch.04）**：本仓不碰内存安全，用"抛错/静默吞/降级成假结论"当 crash 信号；CSV/xlsx/L1/frontmatter/映射 JSON/route query/工具参数是重点。
4. **特征 / 三臂（Ch.05）**：修过的旧行为做相邻变体（`p-1/p/p+1`）；新出口对旧出口做全量快照 diff；确认"修一处漏一处"。
5. **双投影 / 多 Runner（RE-51 Ch.03–04）**：UI 文本是 Printer、状态对象是第二个 Printer，两边同源一致；同一份数据分别走引擎、工具、Host、客户端四条 Runner。
6. **反审 Runner 与门禁（RE-51 Ch.05 + RE-31 Ch.07）**：在**临时副本**里改坏一条 gate 的一段/一个字段，看它是否仍绿；仍绿即为"门禁只证形状"的候选 bug。

## 二、表面 × 武器矩阵

| 表面 | 差分/蜕变 | PBT/种子 | Fuzz/畸形 | 特征/三臂 | 双投影 | 门禁 mutation | 文档对拍 |
|---|---|---|---|---|---|---|---|
| 数值经济核 | ■ | ■ |  |  |  |  |  |
| 数据接入/解析 | ■ |  | ■ |  |  |  |  |
| 投影/证据/路由 | ■ |  | ■ |  | ■ |  |  |
| 客户端状态 | ■ | ■ |  |  | ■ |  |  |
| 门禁/工具链 |  |  |  | ■ |  | ■ |  |
| 文档/合同/skill |  |  |  |  | ■ |  | ■ |
| 真实 DSH/页面 | ■ |  | ■ | ■ | ■ |  |  |

## 三、八条 lane 的作业单

每条只读；临时脚本只放 `/tmp`；不改库、不建卡、不跑 `pnpm build`/`pnpm check`（需要时告知 lead，由 lead 统一跑）；用 `node --test <目标文件>` 或 `node /tmp/<script>.ts` 复现。

### L1 · 经济核算数值核（最高优先）

- 文件：`engine/deal-economics-core.ts`（1781 行）、`deal-finance-core.ts`、`deal-canvas-core.ts`、`quote-core.ts`、`money.ts`、`values.ts`、`rules-core.ts`、`overview.ts`、`health.ts`、`home.ts`。
- 试：六单型（fixed-delivery / time-material / milestone-mfg / recurring-saas / trade-epc / composite 等）的 0、负数、极大值、临界 `scaleBps`、`breakEvenQty` null、资金成本基数/峰值口径、舍入邻居（半进）、月数/数量/单价乘除的顺序；composite 子包 lock 与 0 分翻转；general-fallback 的 `待核实` 传播；`deals_quote` 与 `deals_analyze_deal` 同输入同结论（fixed-delivery 100% 委托 quote-core）；`deals_health` 与 `deals_overview` 同输入同指标。
- 证据：一条 `node -e`/`/tmp` 脚本输出"expected vs actual"；引用 `DATA-CONTRACT.md` 的对应行；核对 184 张归档卡不重复。

### L2 · 数据接入 / 解析

- 文件：`engine/csv.ts`、`xlsx.ts`、`data.ts`、`l1.ts`、`connector-mapping.ts`、`remote-cache.ts`、`ledger-signature.ts`、`snapshot.ts`、`evidence.ts`、`safe-path.ts`、`dates.ts`。
- 试：同一张表 CSV↔xlsx 同值；重复表头/额外列/带引号字段/新行/BOM/CRLF/空行/注释；xlsx shared string/日期/百分比；L1 frontmatter 引号/空白/坏日期；映射 `实体别名` 严格单命中、`__proto__`/constructor/prototype 键、单位 10000× 与外币排除；`数据源映射.json` 的 `l1Caps`、`stageMap`、多余列；remote-cache TTL/SWR/坏行/skipped/去重；`ledgerSignature` 对大小/mtime/新文件/符号链接/顺序/指纹碰撞；snapshot 同日不覆盖/旧快照/无交集；`safe-path` symlink/dangling/特性。
- 证据：用 `/tmp` 临时目录写文件；给固定种子生成器；说明与哪条合同冲突。

### L3 · 投影 / 工具 / Host 路由

- 文件：`tools/tooling.ts`、`render.ts`、`presentation-meta.ts`、`analyze-schema.ts`、`host/index.ts`、`engine/evidence-view.ts`、`session-evidence.ts`、`entry-bootstrap.ts`、`tools/toolview.ts`。
- 试：工具输入 schema 与真实读法不一致（字段名、值域、必填/可选）；`presentationMeta` / render / `/deals-butler/snapshot` / 客户端文本同一事实；8 KiB 截断丢关键证据/unknown（截断后还能不能得出同一结论）；`evidenceRouteCompatible` 假真；`?quarter=`/`?asOf=`/`?view=` 的解析与 URL 编码（`+`、`%00`、重复参数）；owner-only 校验；`fetch` 失败/非 JSON/JSON 炸弹/大数组；`sessionEvidence` 512 ring 淘汰后仍可用？`deals_*` 的 `unknowns` 是否在 render 中丢。
- 证据：直接调用 route handler 或工具注册的 fake host；记录实际返回。

### L4 · 客户端状态机

- 文件：`client/connector-model.ts`、`session-fusion.ts`、`config-bay-view.ts`、`config-hub-view.ts`、`session-desk-view.ts`、`deal-canvas-view.ts`、`evidence-workbench.ts`、`sandbox-view.ts`、`index.ts`、`cockpit-dock.ts`。
- 用 `tests/helpers/client-hooks.ts` 的 `loadPlugin`/`mount`/`act`/`setProps`/`rerender`/`find`；验证初始态、同 quoteId 刷新、edit→revert、reset、open/close、tab 切换草稿、慢旧响应覆盖新快照、hydrate 后截断/重算、`callId` 隔离。
- 试：上次修过（connector 400 步状态机之外）的状态机是否也有同型 bug；`useEffect` 依赖 / 清理 / 闭包旧值；`keys` 复用导致不重挂。
- 证据：可跑 `node --test` 脚本（现有 client 测试可拓展到 /tmp 复制版）；报告"组件状态 → 输出文案"的变化。

### L5 · 门禁 / 工具链（门禁的反向探针）

- 文件：`checks/test-architecture.ts`、`verification-current.ts`、`contract-map.ts`、`verify.ts`、`gate-negative.ts`、`backlog.ts`、`agent-notes.ts`、`tools/run-tests.ts`、`tools/test-telemetry-reporter.ts`、`tools/bugs.ts`、`tools/build-dist.ts`、`tests/helpers/xfail.ts`、`probes/runtime-fixture.ts`。
- 只在 `/tmp` 复制出的小仓库里 mutate 门禁的输入（不要动真仓库）：删一条断言/把 required 改 optional/把命令改成假 pnpm script/藏 knownBug 调用/加入 tests/repro/改计数/改 digest 文件/只改注释 → 看对应 check 是否 exit≠0。**门禁仍绿 = 候选 bug**。
- 查：`verify` 的每个 check 是否都有 `gate-negative` 负控；`bug:new` 是否可绕过活跃索引、同题检测；`verification:digest` 覆盖不到的目录（二进制、隐藏、子模块）；`run-tests` 的 budget 是否可被 env / 解析小把戏绕过；`knownBug` 的 `expectError` 是否只匹配首行。
- 证据：给出"mutation 后命令 exit 0 的实际输出" vs "应有 exit 1"；引 gate 自身 README 承诺。

### L6 · 文档 / 合同 / skill 对拍

- 读 `docs/design/*.md`、`docs/operations/OPERATIONS.md`、`docs/verification/CONTRACT-TEST-MAP.md`、`docs/verification/VERIFICATION.md`、`README.md`、`AGENTS.md`、`.agents/skills/*/SKILL.md`。
- 查：声明与实现不符（数字、字段名、默认值、上限、声称"已覆盖"但测试没断言语义、声称不支持的却支持）；`CONTRACT-TEST-MAP` 每一条的"必须成立的行为"是否只是形状测试；文档里给出的命令是否可复制可执行；`current-verification.json` counts 是否与真值一致。
- 证据：把文档原文（`path:line`）与运行输出并列；如能通过改实现/改断言复现更好。

### L7 · 真实 DSH / 页面 / dist

- 只在 lead 统一跑的探针上取数（或读既有输出）：`pnpm probe:dsh-contract`、`probe:harness`、`probe:page`、`probe:page:states`、`probe:v2`、`probe:overlay`、`probe:schedule`、`probe:dist`。
- 查：`probe:dsh-contract` 只校验已注册 6 个工具，模型可见的 child scope 工具列表是否一致？`snapshotJsonValue` 对嵌套对象是否只查顶层？`probe:page:states` 的 4 fixture 之外（空目录、坏 JSON、超大、离线刷新）是否有未覆盖状态？`dist` 是否缺文件 / 内部 AGENTS 泄漏；`harness` 隔离/凭据 opt-in 的边。
- 证据：探针输出 exit 码 + 关键行；不把 `probe:page` 通过当作视觉通过。

### L8 · 跨出口同事实差分

- 用一份自造输入（`/tmp` 下的 `生意管家` 数据目录，或直接调用 engine 入口）分别喂：
  `evaluateOverview` / `buildHealth` / `quoteCore` / `evaluateDealEconomics` / `serializeBoundedCanvasMeta` / `deals_*` 工具 / `host` snapshot / client 视图文案 / `dealsMatter` 投影。
- 比：同一指标数值相等；同一 unknown 存在所有出口；同一 verdict 方向；金额舍入相同；签名 `ledgerSignature` 相同；`quarter` 同。
- 证据：列出"出口 A=…、出口 B=…、合同应=…"的三列对照；给出最小化输入。

## 四、立卡门槛与流程

1. lane 返回候选清单（title/severity/source/contract引用/repro 命令/actual vs expected/代码行）。
2. lead 复跑一遍；用关键词查 `_backlog/_archived/fixed_bugs/` 去重；不够确定就回炉或丢。
3. `pnpm bug:new --title … --severity … --source … --how … --body-file /tmp/bug-<n>.md --slug …` 建 `排查中` 卡；正文含 `## 症状`、`## 分诊与授权`、`## 复现`、`## 根因（假设 → 已证）`、`## 牵出的失败类`（可选成本轮格式）。
4. 确定性 in-process 的候选在所属测试文件加 `knownBug('BUG-NNN', { expectError: /…/ }, () => …)`，跑 `node --test <file>` 确认输出 `XFAIL BUG-NNN`；跨边界写参数化探针命令。
5. 全部收口后由上跑 `pnpm backlog:verify` → `pnpm check` → 有必要 `pnpm check:full`；更新 `docs/verification/current-verification.json`（counts 与 sourceDigest）并写 VERIFICATION.md 日志。
6. 更新本材料的结果节与题名页 `产出的卡`。

## 五、停止与诚实边界

- 达到 20 张 P0/P1 后继续把 8 个表面打完；**连续一轮无新 P0/P1 且 8 surface 都已过** → 停。
- 不到 20 张就写实际数字，不降级/不重复/不把 P2 硬写成 P1。
- 不修改产品源码、不碰 preset、不写共享/全局 profile、不建 schedule、不用真实数据/真实模型、不 commit/push。

## 六、基线记录

- `pnpm check`：exit 0；`health: tests 495/495 (11.43s / budget 60.0s, slowest …3507ms)`；`verify: ok — 31 notes, 35 issues, 184 bugs, 13 methods, 21 contract rows, xfail 0, repro-dirs 0`；`gate-negative 28/28`（2026-12-22 本轮开工时实测）。
- 第一轮 67 张（P0 1 / P1 12 / P2 54），第二轮 93 张（P0 1 / P1 43 / P2 49），均归档，当前活跃 bug 0。
