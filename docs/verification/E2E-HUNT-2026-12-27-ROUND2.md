# 2026-12-27 第二轮 E2E 猎人轮：27 张 P1 与 RE-61 五通道 × 双轨 Oracle

> 状态：**只报不修**。27 张卡（BUG-514–540）全部 `排查中`，未改产品源码、未改 preset/共享 profile。
> 输入：RE-61 九篇、上轮 [E2E-HUNT-2026-12-27.md](E2E-HUNT-2026-12-27.md)（57 卡已修）、git 历史（round 1–5 的 500+ 已修卡与 V8/V9/W1–W4 修复）。
> 本文件给的是**怎么拟订多样的 E2E、工具投资判断、这一轮抓到了什么**，不是修复记录，也不能当 27 张卡的验收。

## 一句话结论

**这轮最贵的不是「再买一个 E2E 工具」，而是让已经存在的 oracle 说真话，并把「同快照两个出口必须同一个数」写成不变量。**
27 张全是 P1（source：contract 20 / toolchain 7）。按失败面：E2E 量具 7 张（514–519、533）；workflow/guard 6 张；dealBoard 跨出口 3 张；data intake 3 张；quote 2 张；session 投影 4 张；client 状态 2 张。其中至少 8 张是同族复发的残余（BUG-253 / 466 / 103 / 259 / 140 / 512·455 / 457 / 474–477）。
历史 500+ 张修复的分布也说明这一点：**P1 几乎全部来自跨出口、合同边界与「同事实第二个推导处」，不是文案**。本轮沿用同一刀法，并首次把 **property fuzz** 与 **真实页面 16 charter 全跑** 放进同一张清单。

## 一、这轮如何拟订「多样」的端到端测试

按 RE-61 的五条无实现偏置通道 × 两条 Oracle 轨道（前端可见 + 后端确定性真态），拆成 8 条只读 lane，每条都给**能红、确定、快**的复现：

| lane | RE-61 通道 | 观察面 | 实际手法 | 产出 |
|---|---|---|---|---|
| quote-economics | 领域不变量 + 历史逃逸 | quote-core / deal-economics / analyze | 12000 例价格门槛 fuzz；1200 例 Layer1 parity；nullable 字段「省略 ≡ null」；sampleSize 门槛 | BUG-531, 532 |
| board-overview | 领域不变量 + 同事实一个 owner | overview / health / dealBoard / snapshot | 跨出口已签/回款对比；缺表、空ID、首行无效的邻接变体 | BUG-521–523 |
| data-intake | 真实对象克隆（脏数据矩阵） | CSV/xlsx/映射/远程缓存/证据 | canonical 同名列 mapping、遗留 mapping 的额外列、人民币表头括号 token | BUG-526–528 |
| host-routes | 需求对抗 + 权限边界 | host route / guard-policy / override store | guard 顶层类型 typo → 未登记会话 / 被篡改 hash 是否仍被拒 | BUG-534 |
| workflow-layer | 合同边界 + 单调门禁 | workflow gate / host operator / Layer 0–2 | host step exit gate 非 block；跨字段语义；title；显式阈值；applicableArchetypes | BUG-520, 524, 525, 529, 530 |
| client-state | 历史逃逸 + 对抗误用 | DealBriefDrawer / HomeQuickAsk / session-fusion | 同 asOf 刷新换 evidenceId；launch 失败是否吞稿；focusAnchor 跨会话 | BUG-535–540 |
| session-projection | 领域不变量（同源投影） | session-matter-core / workflow-audit / deal-canvas | 真 v2 audit meta → dealsMatter；quote→overview 序列；预演 vs prefill | BUG-536–538 |
| e2e-tooling | 工具链自测（把量具当被测物） | runner / recorder / session / fixtures / charters | 真页面 16 charter 全跑；空样本/恒真 wait/未用 wait 返回值/合成 scenarioId replay | BUG-514–519, 533 |

**真实页面实跑（不是替代物）**：

- `pnpm check` 基线：**1089/1089 pass, xfail 0**；verify ok（513 bugs, 24 contract rows）；gate-negative exit 0。
- `node probes/e2e/runner.ts --check-charters`：16/16 Gate 01 ok。
- `node probes/e2e/runner.ts --scenario all`（不带 `--inspector`）：13 PASS + 2 个 `INSPECTOR_NOT_REQUESTED`（US-V8-10/16 按设计要求 `--inspector`）+ US-V8-01 FAIL；随后 `--scenario US-V8-10 --inspector` 与 `--scenario US-V8-16 --inspector` 均 PASS。**按 charter 的要求加 flag 后 15/16 PASS，US-V8-01 是 BUG-533 的既有失败。**
- 已跑的真页面资产：US-V8-02…16（含 390px、EN 静态 locale、seeded session、xlsx、scale-120、Inspector）。US-V8-01 的 en-locale-check 失败是工具链 locale 冲突（BUG-533），不是产品 EN 文案回归（US-V8-11 静态 EN 全绿）。
- `pnpm check:full`（`npm_config_cache=/tmp/deals-npm-cache`）：**exit 0** — `pnpm check`（typecheck、1110/1110 pass、xfail 18、verify ok、gate-negative 80）+ `check:runtime` 8/8 探针 + `probe:dist` 通过。首次 check:full 的 dist-smoke page probe 90s timeout（环境抖动）；重跑 `probe:dist` 通过后整链复跑 exit 0。

**免费四条底线（RE-61 第 4 章）**：本轮查出「零 console error / 零 HTTP error」的 E2E 口径实际只统计 7 个正则的 console.error 与 `/deals-butler/` 的 4xx/5xx（BUG-516）——这不是新增框架能解决的，是把 `runtime_issues` 的全量计数与 `console.jsonl`/`network.jsonl` 对账。

## 二、27 张 P1 按失败面分组

| 组 | 卡 | 一句话 |
|---|---|---|
| E2E 量具诚实 | 514–519, 533 | 夹具被规则跳过却 `undefined ||` 放行；Day0 wait 恒真；runtime_issues 窄过滤；对比度零样本 fail-open；charter 声明有步骤 runner 没断言；副检查 replay 断链；US-V8-01 locale 冲突 |
| workflow / guard | 520, 524, 525, 529, 530, 534 | host step 非 block 出口失败被吞；入口门禁无语义校验；缺 title → blocked 不能接；host 忽略显式阈值；applicableArchetypes 运行期未强制；guard 顶层类型 typo fail-open |
| 跨出口算术 | 521–523 | 缺合同表 dealBoard 回款合计变 0（overview 仍有逾期）；合同去重与空 ID 两个 reader 打架；回款可选合同ID 空 → overview 计入 / dealBoard 排除 |
| 数据 intake | 526–528 | 映射后的 table 证据摘录仍是 raw（10,000× 差）；标准表头齐全 + 遗留 mapping 额外列整表拒绝；「金额（含税）」被判外币阻断映射 |
| quote / 经济学 | 531, 532 | 省略 scopeDefined 仍 confidence 已证实；historyBaseline 不看 sampleSize |
| session 投影 | 535–538 | focusAnchorId 跨会话串锚；dealsMatter 不折叠 v2 workflow-audit；v1 quote→overview lastVerdict 残留；Paste 预演 clamp 与沙盒 prefill 不同源 |
| client 状态 | 539, 540 | 同 asOf 刷新原文视图旧 payload 配新标题；快捷追问失败吞掉整句草稿 |

**同族复发（修复不完整）**：253 → 531；466 → 525；103 → 526；259 → 527；140 → 538；487 →（候选，未立案）；512/455 的「空样本 fail-open」→ 517；457 → 519；474–477 → 533。这正是 RE-61 的「历史逃逸 bug 通道」：每条旧卡的**邻接变体**都是新卡。

## 三、E2E 工具投资判断：先修量具，再谈新工具

| 能力 | 现状（2026-12-27） | 本轮发现 | 判断 |
|---|---|---|---|
| 启动 | 隔离 `DSH_HOME` 的 `pnpm harness setup` / `start`，自动端口；`probes/e2e/session.ts` 等待 `dsh web: URL` | 本轮未重新审计启动；`--scenario all` 不带 `--inspector` 时 2 条按设计 FAIL（应显示如何加 flag） | 不买新东西 |
| 模拟 | fixtures（demo/empty/adversarial/xlsx/scale…）、`seeder.ts` LLM-free 会话注入、locale overlay、`asOf` | locale overlay 与「运行期切换」互相打架（533）；adversarial 夹具被规则丢弃（514） | 修夹具与 overlay，不做新模拟器 |
| 留痕 | manifest/trace/network/console/receipt/failure-dump/fixture bundle | receipt 形状校验已可信（上轮修复）；但 `runtime_issues` 过滤太窄（516）、对比度 0 样本通过（517） | 把 oracle 采样计数写进收据并 gate |
| 日志 | server log + console/network JSONL | 无对账（516） | 加 receipt ↔ console/network 计数一致性 |
| 截屏 | 每步 screenshot；失败 dump 带 FAIL 图；`--keep` 不需要 | 本轮无新发现 | 够用 |
| 还原 | `--replay <run-dir>` 从自带 fixture 还原 locale/viewport/inspector；主 16 条可用 | 6 个副检查 manifest 的 replayCommand 直接抛 Unknown charter id（519） | 给 manifest 记 charterId |
| 断言/故事 | 16 条 Gate 01 charter；Gate 03 receipt；双轨 oracle；`--inspector` | charter 文字与 runner stepId 没有机器映射；多条整步缺失（518）；对比度/undefined 空样本 fail-open（514/517） | **最高 ROI：charter `stepIds` + `mustSample` helper + wait 返回值 lint** |

**不建议再投资**（RE-61 的反面清单）：再引一个浏览器框架、常驻重型 MCP、大模型自由逛、自愈改断言、全量视觉 CV。**这轮 27 张没有一张需要新框架；全是已有门禁/合同边界的「说真话」问题。**

## 四、沉淀的测试资产

- **27 张 `_backlog/bugs/BUG-514..540` 卡**：每张含 `## 抓法`、`## 症状`、`## 复现`（命令+实际输出）、`## 预期合同及出处`、`## 根因定位`、`## 去重`、`## 修复判据`。
- **knownBug() xfail 守卫：18 条 / 18 张卡**（每条绑定活跃卡，修好后自动 XPASS 催转正）：
  - `tests/probes/e2e-toolkit.unit.test.ts`：BUG-514；
  - `tests/engine/workflow-gate-invariants.contract.test.ts`：BUG-520、524、525、529、530；
  - `tests/tools/guard-policy-shape.tooling.test.ts`：BUG-534（含 1 条普通负控）；
  - `tests/engine/cross-exit-cash-invariants.contract.test.ts`：BUG-521、522（两变体）、523；
  - `tests/engine/quote-confidence-invariants.contract.test.ts`：BUG-531（两出口）、532；
  - `tests/engine/session-matter-invariants.contract.test.ts`：BUG-536、537、538；
  - `tests/client/focus-anchor-session-isolation.client.test.ts`：BUG-535。
  - 未做 xfail 的 9 张（515–519、533）是 E2E runner 级假绿，断言需要真浏览器/整条 runner，留在卡内 `## 复现` 的命令证据。
- **可复查现场**：`runtime/e2e-runs/20261227-052830-us-v8-01`（en-locale-check FAIL）、`20261227-053316-us-v8-16`（inspector 缺 flag）、`20261227-053348-us-v8-10` / `053407-us-v8-16`（带 inspector PASS）；`runtime/e2e-runs` 为 gitignored。
- **本轮 fuzz 资产**：quote 12,000 例价格门槛 fuzz、1,200 例 Layer1 parity、1,500/800 例经济学合法域 fuzz 均未发现新破坏（已排除，不凑数）——边界被证明在舍入口径上；发现的 2 条是字段缺省/样本数门槛，不是算错。
- 本报告 + `docs/verification/README.md` 索引。

## 五、质量流程建议（不改合同，仅建议）

1. **charter 与 runner 机器对账**：charter 增 `stepIds`，`e2e:charters` 校验每条 step/oracle 至少一个 runner 断言；禁止丢弃 `waitForSelector(...).catch(() => false)` 的返回值。
2. **oracle 非空采样**：对比度、CJK、undefined 对象统一 `mustSample(n)`/`mustFind`，0 样本必须 FAIL。
3. **收据计数对账**：`runtime_issues` 必须等于 console/network 全量计数（不再用 7 词 relevance bar），`Network.loadingFailed` 计入。
4. **每次大改后跑一次全 charter**：`--scenario all --inspector` 作为 V9 类界面变更的收口门；副检查也要可 replay（charterId）。
5. **跨出口 same-fact 不变量**：overview.collections ↔ dealBoard.cashSummary、deals_analyze_deal ↔ workflow host operator、quote ↔ analyze 的等价断言（本轮 521–523/529 就是这么抓到的）。

## 六、未验证边界

- 27 张全 `排查中`：只报不修，未逐张判根因（卡内写的是已证根因/假设，未做修复验收）。
- 未接真实远端 LLM 会话；未做多用户并发/真实企业 OAuth；未做 Firefox/Safari；未做真人视觉走查。
- `pnpm check:full` 已 exit 0（1110/1110、xfail 18、check:runtime 8/8、probe:dist）；未做真实远端 LLM、真人视觉。
- 3 条边界候选未立案（P2/可达性未证实）：`pendingAsk` 单槽并发 ask、inspect 旧 canvas 的 viewRequest、board 暂时消失时 selectedDealId 保留（F3）、grep 的 `include` 未被 guard 校验、guard `deals_review_action` agentPreset 缺省。
- 严重级均为 P1；P0 0。P1 判定以「错钱/错判定/跨会话/假绿/主流程被阻断」为准；没有把 P2 文案/风格凑进来。
