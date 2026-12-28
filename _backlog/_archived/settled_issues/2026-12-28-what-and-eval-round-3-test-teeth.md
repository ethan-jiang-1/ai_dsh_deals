---
status: 已结
opened: 2026-12-28
---

# What & Eval 第三轮：给 1,340 个全绿测试补上边界牙齿

> 立卡：2026-12-28 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

去向：implemented — [验证记录](../../../docs/verification/VERIFICATION.md)（支撑研究：[What & Eval 第三轮：测试的牙齿](../research/what-and-eval-round-3-test-teeth/README.md)）

**授权：** 用户 2026-12-28「第三轮剥洋葱」直派：先在 `_backlog/research/` 推敲，有信心后 promote 本卡并按仓库流程落地。本卡只改测试、`checks/test-teeth.ts`、`package.json` 与 owner 文档；不改产品行为，不动 `presets/`，不碰 `~/.dsh`，不新增依赖。

**问题与期望结果：** 193 个测试文件 / 1,340 个全绿用例、`xfail 0`、`gate-negative` 109 变异全杀——但第三轮用 20 个语义变异抽检 `quote-core.ts`，**只杀死 6 个、14 个幸存（30%）**，且 14 个全部躲过全量 193 文件复验；其中 10 个是真实的边界行为翻转（阈值相等点、季度末日期、`gte` 谓词、`quoteGross` 调整项等）。`quote-core.ts` 行覆盖 97.18%。期望：把这 10 个真边界变成「改错就红」的公开 seam 行为测试，并加一条固定目录的 `test-teeth` 变异 canary 永久守住它们，让「测试会不会红」从口号变成可复跑的读数。

**当前情况：** 研究见 [2026-12-28-test-teeth-probe.md](../research/what-and-eval-round-3-test-teeth/2026-12-28-test-teeth-probe.md)。20 个均匀抽样变异：6 杀 / 14 存；14 个幸存者里真边界 10（#7、8、10、11、12、14、16、17、19、20）、显示层最低级 2（#4、6）、等价 2（#2、15）。`gate-negative` 109 个变异的 oracle 是 `verify`/规则门禁，不是这 1,340 个测试；`validation-design.md` 与 Two-Edit Ruler 都没有「断言要能证伪」的要求。

**未决问题：** 无。已决：canary 独立运行（`pnpm test:teeth`，实测约 7.8s），不挂 `pnpm check`（按 Out of Scope）也不挂 `pnpm check:full`；由入口与文档引用。

**下一步：** 按 `## 落地记录` 写红测试 → 最小实现 → 复测。

## 已知与未决

- 研究依据：[2026-12-28-test-teeth-probe.md](../research/what-and-eval-round-3-test-teeth/2026-12-28-test-teeth-probe.md) §2–§5。
- 不重复：Round 1 的词汇/五波、Round 2 的 9 切片与 E1 都未触及「测试敏感度」；本轮不是再启架构波次。
- 负知识边界：不用同模型辩论代实测、不调松 Release `pass^3`；本卡无模型/页面面变化（`## 真实面`）。

## 方案与取舍

**Behavioral What（`Current -> Desired`）**

- Current：`quote-core` 的 10 个真边界无人断言；把对应比较符翻转后 1,340 个测试全绿。`gate-negative` 只证明门禁会咬合。
- Desired：10 个真边界各有断言，且在公开 seam 上「对应变异 → 红、原实现 → 绿」双证；`pnpm test:teeth` 用固定 canary 目录（≥8 个变异）把「改错会红」变成可复跑的机械读数；canary 遇到源码片段消失或变异存活都 fail-closed；补上 owner 文档规则（边界要有两侧 + 相等点断言）。
- **Pre-Agreed Seam：** 纯 Node 行为测试走既有公开 seam（`evaluateQuoteVerdictOnly`、`computeMustNegotiate`、`evaluateQuoteSandbox`、format/parse 函数、`computeOverviewFiguresForThreshold`、`solvePriceAtMarginBig` 等）；`checks/test-teeth.ts` 的 CLI `pnpm test:teeth` 是新增的只见证面。权衡：能抓——阈值相等点/开闭区间的漏测；会漏——非边界语义错误、其他模块；代价——10 个断言 + 约 200 行 canary，实测约 7.8s（原估 ~50s 已修正）。
- **Out of Scope：** 不改产品行为、不动 `packages/dsh-deals-butler/src/**` 与 `presets/`；不做全仓抽样；不给等价变异写测试；不新增依赖；不把 canary 挂进 `pnpm check`。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | 断言只走公开 seam 的返回值/抛错；不引私有 `lib/`、不读源码文本（canary 自身需要源码子串除外，且它只是验证基建） |
| 状态 | canary 变异前记录原文、`finally` 恢复并校验；异常/中断路径不留下改坏的源码；工作树保持干净 |
| 边界 | 10 个真边界覆盖 `===` 阈值、开闭区间、季度末日期、`gte` 相等点、`quoteGross` 调整项；每个都有「变异红 → 原实现绿」双证 |
| 多出口 | `evaluateQuoteVerdictOnly` 与 `computeMustNegotiate` 等 seam 与真实出口同源，不复制另一套 oracle |
| 信任边界 | canary 只在本仓内改临时源码、跑 `node --test`；零网络/零依赖/不改全局 |
| 漂移 | 源码片段找不到时 fail-closed（不静默 skip）；README/AGENTS/VERIFICATION 与实测数字同步 |

## 真实面

无页面/模型可见面变化：本卡只改 `tests/`、`checks/test-teeth.ts`、`package.json` 与验证文档。真实面是仓库门禁与测试：`pnpm test:teeth`、`pnpm test`（1,340 基线 + 新增）、`pnpm verify`、`pnpm gate:negative`、`pnpm typecheck`。不涉及 DSH 挂载/页面/模型。

## 验收标准

1. **AC-1 · 边界行为测先红后绿**：研究里 10 个真边界（#7、8、10、11、12、14、16、17、19、20）**各自**至少 1 条公开-seam 行为断言；每条都记录「对应变异下该测试失败 → 恢复原实现后通过」的双证（命令与读数）；原 HEAD 1,340 个测试保持全绿并新增这些用例。
2. **AC-2 · `test-teeth` canary**：新增 `checks/test-teeth.ts` + `pnpm test:teeth`；固定 catalog ≥8 个变异，每个是「源码唯一子串替换 + 对应测试文件子集」，全部必须 killed；`pnpm test:teeth` exit 0 并输出计数。**反证**：抽掉一条预期断言（或改成等价变异）→ 必红；`find` 子串缺失 → 必红不静默 skip；失败/异常后工作树恢复干净。
3. **AC-3 · 规则内化**：`_backlog/methods/validation-design.md` 与 `tests/AGENTS.md` 写明「边界行为必须断言两侧 + 相等点；证明会红靠变异实测」；`CODING_STANDARDS.md` Standards 轴加一条边界/开闭区间检查。不新增大段散文。
4. **AC-4 · 全量不回退**：`pnpm typecheck`、`pnpm verify`、`pnpm test`（全绿，含新增）、`pnpm gate:negative` exit 0；零新增依赖；零改 `packages/` 产品源码与 `presets/`；`pnpm test:teeth` 实测耗时记录在案。
5. **AC-5 · 审查与记录**：Fresh-Context `Spec ∥ Standards` 双轴审查通过（0 P0/P1）；同步 `docs/verification/VERIFICATION.md` 与 `current-verification.json`（按既有流程实跑后）；归档本卡与支撑研究。

## 落地记录

开工：2026-12-28；收口：2026-12-28。范围（实际）：`tests/engine/quote-core-boundary.contract.test.ts`、`tests/checks/test-teeth.contract.test.ts`、`checks/test-teeth.ts`、`package.json`、`tests/AGENTS.md`、`_backlog/methods/validation-design.md`、`CODING_STANDARDS.md`、`checks/README.md`、`checks/AGENTS.md`、`docs/operations/OPERATIONS.md`、`docs/verification/CONTRACT-TEST-MAP.md`、`docs/verification/VERIFICATION.md`、`docs/verification/current-verification.json`、`docs/product/ROADMAP.md`、`README.md`、`.agents/skills/deals-bug-fix/SKILL.md`、本卡、研究目录与索引。零改 `packages/` 产品源码 / `presets/` / `~/.dsh`；零新增依赖。

- **先红 / 研究证据：** 清洁 `HEAD = 935ee5f` 上对 `quote-core.ts` 的 187 个比较/相等运算符均匀抽 20 个做语义变异：21 个 import quote-core 的测试文件（209 tests）只杀死 6 个（30%）；14 个幸存者再跑全量 193 文件 / 1,340 用例仍全绿（10 个真边界、2 个显示层最低级、2 个等价）。该文件行覆盖 97.18% / 分支 79.34%。逐条见 [研究主报告](../research/what-and-eval-round-3-test-teeth/2026-12-28-test-teeth-probe.md) §2–§3。
- **实现：** 新 `tests/engine/quote-core-boundary.contract.test.ts`（5 tests 覆盖 10 个真边界：相等点 + 两侧邻居，含精确字面量期望，如 quoteGross 2% 底价 = `938_333_888`）；新 `checks/test-teeth.ts` + `pnpm test:teeth`（10 个固定 canary 变异：唯一源码子串替换 → 边界测试必须 exit 1 → finally 还原。CLI 在临时副本上运行、不碰工作树；变异前基线必绿；只认 exit 1=killed / exit 0=survived，超时/信号/缺文件=error；空 manifest 也 error；片段 0/2 命中 fail-closed）；新 `tests/checks/test-teeth.contract.test.ts`（4 tests：manifest 完整性、mutateSource fail-closed、killed∥survived∥恢复、红基线/空 manifest 拒绝）；`package.json` 新增独立 `pnpm test:teeth`（**不进** `pnpm check`，按 Out of Scope）；`validation-design.md`、`tests/AGENTS.md`、`CODING_STANDARDS.md`、`checks/README.md`、`checks/AGENTS.md`、`docs/operations/OPERATIONS.md` 同步；`CONTRACT-TEST-MAP.md` 边界台账加「阈值相等点」并重算指纹。
- **红证（逐条可见）：** `pnpm test:teeth` → `test-teeth: ok — 10/10 mutation(s) killed`（实测约 7.8s）；临时删掉 `quote-core-boundary` 里 `assert.equal(atFloor.verdict, '有条件接')` 一行 → `1 mutation(s) survived: floor-margin-equality`、`killed 9/10`、exit 1（改回后 10/10）。自测里另有「红基线不会计 killed」「空 manifest 不会 pass」「survivor 被报告」的反例。
- **绿：** `node --test tests/engine/quote-core-boundary.contract.test.ts` 5/5；`node --test tests/checks/test-teeth.contract.test.ts` 4/4；`pnpm test` **1349/1349 pass / 0 fail / xfail 0**（主机 load 26–42 下默认 120s 墙钟预算首次 1347/1348 仅 health BUDGET EXCEEDED；用 `DEALS_TEST_WALL_BUDGET_MS=600000 DEALS_TEST_SINGLE_BUDGET_MS=120000` 复跑 1349/1349、105.06s）；`pnpm typecheck` exit 0；`pnpm verify` exit 0；`pnpm gate:negative` 109 mutation(s) passed in 113.1s（load 26–42 的高负载；同日较早 load 正常时 40.5s）；最终 `npm_config_cache=<temp>` 下 `pnpm check:full` **exit 0**（tests 1349/1349、verify ok、gate-negative 81.3s、check:runtime + probe:dist 全过；此前一次 check:full 仅在 dist-smoke 因 `~/.npm` root-owned cache EPERM 失败，换可写 cache 重跑即过，非代码回归）。
- **审查驱动修复（首轮 4 P1 + 多 P2，已全部合入）：** ① canary 原先把任何非 0 退出都记 killed、且不跑基线（红测试文件/空 manifest 也过）→ 加基线必绿 + 只认 status 1 + 其余 error + killed==manifest 才 pass；② SIGINT 下原位变异留脏 → CLI 改临时副本（`mkdtemp + cpSync`，结束 `rmSync`），工作树不被改；③ 曾误把 `pnpm test:teeth` 挂进 `pnpm check`（与本卡 Out of Scope 冲突）→ 已撤回，保留独立入口；④ 新测试原只有相等点 → 补两侧邻居（`fundingDays` ±1、floor ±1bp、季度末 ±1 天、amount 边界 ±1 分、gte 上下）与精确期望；⑤ 补文档入口/指纹。首轮 2 轴均要求修改；复看通过后记 `审查：` 行。

## 反例走查

- **执行者：** Fresh-Context 两轴只读子代理 Spec `r3-spec-review` ∥ Standards `r3-standards-review`（2026-12-28，两轮）。
- **命令：** `git diff HEAD` + 新文件读取；`node --test tests/engine/quote-core-boundary.contract.test.ts`（5/5）；`node --test tests/checks/test-teeth.contract.test.ts`（4/4）；`pnpm test:teeth`（10/10 killed，~7.8s）；临时删掉 `assert.equal(atFloor.verdict, '有条件接')` → `1 mutation(s) survived: floor-margin-equality` / `killed 9/10` / exit 1，恢复后 10/10。
- **结果：** 首轮 2 轴共 4 P1 + 多 P2 全部修复并复测；二轮两轴均 **PASS**（0 P0 / 0 P1）。
- **发现：** ① canary 原先无基线、非 0 即 killed → 加基线必绿 + 只认 exit 1 + 其余 error + 空 manifest error；② 原位变异 SIGINT 留脏 → CLI 改临时副本；③ 曾误改 `pnpm check` 组成 → 按 Out of Scope 撤回；④ boundary 断言只有相等点 → 补 ±1 两侧与精确期望；⑤ 文档入口/指纹漂移。
- **未覆盖：** 真实模型/页面（本切片不触及）；未做全仓 mutation score（本 canary 只守 quote-core 的 10 个抽样点）；timeout/signal 分支只有实现无独立回归测；`floor` 1201 侧未单列。

审查：通过 — Spec (r3-spec-review) ∥ Standards (r3-standards-review) / 2026-12-28 / 第三轮 test-teeth 边界行为测 + canary。

```json issue-evidence
{
  "changes": [
    "checks/test-teeth.ts",
    "tests/engine/quote-core-boundary.contract.test.ts",
    "tests/checks/test-teeth.contract.test.ts",
    "package.json",
    "tests/AGENTS.md",
    "_backlog/methods/validation-design.md",
    "CODING_STANDARDS.md",
    "checks/README.md",
    "checks/AGENTS.md",
    "docs/operations/OPERATIONS.md",
    "docs/verification/CONTRACT-TEST-MAP.md",
    "docs/verification/VERIFICATION.md",
    "docs/verification/current-verification.json",
    "docs/product/ROADMAP.md",
    "README.md",
    ".agents/skills/deals-bug-fix/SKILL.md",
    "_backlog/issues/README.md",
    "_backlog/research/README.md",
    "_backlog/_archived/settled_issues/README.md",
    "_backlog/_archived/research/README.md",
    "_backlog/_archived/settled_issues/2026-12-28-what-and-eval-round-3-test-teeth.md",
    "_backlog/_archived/research/what-and-eval-round-3-test-teeth/README.md",
    "_backlog/_archived/research/what-and-eval-round-3-test-teeth/2026-12-28-test-teeth-probe.md"
  ],
  "criteria": [
    { "criterion": "AC-1 10 个真边界各自有公开 seam 行为断言，并记录变异红→原实现绿双证", "result": "pass", "evidence": "tests/engine/quote-core-boundary.contract.test.ts 5 tests 覆盖 10 边界（相等点+两侧）；pnpm test:teeth 10/10 killed；临时删 assert.equal(atFloor.verdict,'有条件接') → 1 survived/9 killed/exit 1，恢复后 10/10" },
    { "criterion": "AC-2 checks/test-teeth.ts + pnpm test:teeth：≥8 固定变异全 killed、反证必红、find 缺失必红、异常后工作树干净", "result": "pass", "evidence": "pnpm test:teeth → test-teeth: ok — 10/10 mutation(s) killed（~7.8s）；基线必绿、只认 exit 1=killed/0=survived、其余 error、空 manifest error、CLI mkdtemp 临时副本；tests/checks/test-teeth.contract.test.ts 4/4" },
    { "criterion": "AC-3 validation-design.md + tests/AGENTS.md 写边界两侧+相等点；CODING_STANDARDS.md Standards 轴加边界检查", "result": "pass", "evidence": "validation-design.md §Boundary claims need the equality point and the red proof；tests/AGENTS.md 边界断言要成对；CODING_STANDARDS.md 第 8 条" },
    { "criterion": "AC-4 typecheck / verify / test（全绿含新增）/ gate:negative exit 0；零新增依赖；零改 packages 与 presets；test:teeth 耗时记录", "result": "pass", "evidence": "pnpm typecheck exit 0；pnpm test 1349/1349、0 fail、xfail 0；pnpm verify ok；pnpm gate:negative 109 mutation(s) passed in 113.1s（load 26–42）；pnpm test:teeth ~7.8s；git diff 无 packages/ 产品源码与 presets/ 改动，零依赖新增" },
    { "criterion": "AC-5 Fresh-Context Spec ∥ Standards 双轴审查通过，更新 VERIFICATION/current-verification，归档卡与研究", "result": "pass", "evidence": "r3-spec-review、r3-standards-review 二轮均 PASS（0 P0/P1）；docs/verification/VERIFICATION.md 已同步；current-verification.json 已按 digest 更新；本卡与研究目录已归档" }
  ],
  "gates": [
    { "command": "pnpm typecheck", "exit": 0 },
    { "command": "pnpm test", "exit": 0 },
    { "command": "pnpm verify", "exit": 0 },
    { "command": "pnpm gate:negative", "exit": 0 },
    { "command": "pnpm test:teeth", "exit": 0 },
    { "command": "npm_config_cache=<temp> pnpm check:full", "exit": 0 }
  ],
  "unverified": [
    "真实模型/页面未跑（本切片不触及产品运行态）",
    "未做全仓 mutation score；canary 只守 quote-core 的 10 个抽样点",
    "高负载（load 26–42）下 pnpm test 默认 120s 墙钟预算首次 1347/1348 仅 health BUDGET EXCEEDED；放宽 DEALS_TEST_WALL_BUDGET_MS=600000、DEALS_TEST_SINGLE_BUDGET_MS=120000 复跑 1349/1349（105.06s）",
    "timeout/signal 失败分支只有实现无独立回归测；floor 1201 侧未单列",
    "首跑 pnpm check:full 仅在 dist-smoke 因 ~/.npm root-owned cache EPERM 失败（环境），npm_config_cache=<temp> 重跑 exit 0"
  ]
}
```

## 关闭条件

- AC-1..AC-5 全满足；`pnpm test:teeth` 与 `pnpm check` 均 exit 0；双轴审查通过；归档本卡与支撑研究目录（同一次变更）。
