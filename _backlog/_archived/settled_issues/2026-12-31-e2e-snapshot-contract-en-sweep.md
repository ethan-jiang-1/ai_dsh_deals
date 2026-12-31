---
status: 已结
opened: 2026-12-31
---

# e2e 快照契约恢复：`US-V8-11` EN 全应用巡检与 snapshot `sources` 形状漂移

> 立卡：2026-12-31 ｜ 状态：已结 ｜ 类型：Task ｜ 结论倾向：现在做 ｜ 可关闭：是

**问题与期望结果：** `pnpm e2e:run --scenario all` 的 `US-V8-11`（真实 EN 全应用巡检）第 3 步
`en-studio-and-configbay` 直接抛 `TypeError: ((intermediate value) ?? []) is not iterable`（`probes/e2e/runner.ts:1011`）——
`overview.sources` / `health.sources` / `quotes.sources` 的真实形状是 `{ read: [...], skipped: [...] }`，runner 却按数组展开。
后果：EN 巡检只跑了 2 步就死，V12 的 EN 知识地图/规矩/数据助手（`en-studio-and-configbay` 里读的三段）**根本没被走到**；`e2e:charters` 16/16 是纯结构，`check` / `check:full` 都不跑 e2e → 从 V10 到 V12 一直没人发现。

**期望结果：** e2e runner 的 snapshot 读取有**一处**共享的只读 reader（`{read, skipped}` 双形），`US-V8-11` 恢复三步全走；再用一个可执行的契约测试把「把对象当数组」的旧写法钉死，以后 snapshot 形状漂移能红出来。

**当前情况：** [真机走查 §R-02](../research/ui-1-0-reality-e2e-audit/2026-12-31-ui-1-0-reality-e2e-audit.md) 已确证；`git log -S` 显示 V10 `b36c1d6` 引入该 spread，12-29 的 `US-V8-11` 还 PASS；`runtime/e2e-runs/20261231-174025-us-v8-11/report.md` 有失败串。另有两条长红与 V12 无关：`US-V8-12-shared`（shared profile 无模型凭据弹「开始使用」门挡住 `v8-open-studio-btn`，12-29 起红）、`US-V8-10/16`（charter 需 `--inspector`，不带就红）。本轮至少把它们**如实列出**，不再把 `--scenario all` 当全绿。

**未决问题：** 本卡只恢复 EN 巡检与快照契约；shared 凭据门与 `--inspector` 两条属既有环境/设计边界，记未验证，不在本卡修。

**下一步：** 先红（当前已红）→ 在 `probes/e2e/` 建共享 reader 并让 runner 用它 → 跑 `pnpm e2e:run --scenario US-V8-11` 转绿 → 加 contract 测试与注释 → 写未验证边界。

## 研究依据

- [真机走查报告 §3 R-02 / R-08](../research/ui-1-0-reality-e2e-audit/2026-12-31-ui-1-0-reality-e2e-audit.md)

## 方案与取舍

- 选「共享 reader + 契约测试」：只在 runner 这一处把 `sources` 改 `sources.read ?? []` 也能转绿，但下一位还会犯；集中一个导出函数（`probes/e2e/snapshot-read.ts`）并加 `tests/probes/` 契约测试。
- 不放开 `e2e:run` 进 `check:full`（会动门禁组成，需用户授权）：本卡只恢复场景 + 单测。`pnpm check` 不会再红。
- `US-V8-12-shared` 与 `--inspector` 不在本卡修：一个要凭据（环境）、一个是 charter 自带 `requiresInspector` 设计；在 e2e 的说明/报告里写明。

## 逃逸面清单

| 逃逸面 | 结论 / 证据 |
|---|---|
| 合同 | `snapshot.sources` 形状＝`{read, skipped}`（`DATA-CONTRACT` 既有）；reader 双形 fail-closed。 |
| 状态 | 无状态；纯读取。 |
| 边界 | 缺 `sources` 返回空；`sources` 是数组或 `read/skipped` 非数组 → 显式 throw（fail-loud，不给假绿）；`read` 里未解析项不丢。 |
| 多出口 | `US-V8-11` 的 `lineageDataValues` 与 `US-V8-14` 的 unknown 判定走同一 reader。 |
| 信任边界 | 只读 snapshot 数据；不写、不外发。 |
| 漂移 | 契约测试覆盖 `{read,skipped}` 对象形状与旧数组形状的区分；旧写法会红。 |

## 真实面

- `pnpm e2e:run --scenario US-V8-11`（隔离 harness + 真 Chrome + EN）三步全走；`pnpm e2e:run --scenario US-V8-14` 联动（依赖 source-ledger 卡）。
- `tests/probes/` 契约单测。
- 未验证：`--scenario all` 全绿仍不能宣称（`--inspector` 与 shared 凭据门）；真实 LLM。

## 验收标准

- **AC1**：`pnpm e2e:run --scenario US-V8-11` PASS，report 的 3 个 step（en-l0-sweep / en-drawer-and-sandbox / en-studio-and-configbay）都是 pass；`description` 里的 `chromeLen`/`bayLen` 等非零。
- **AC2**：runner 不再对 `sources` 对象做数组展开；所有 source 读取经共享 reader；`tests/probes/` 有一条 contract 测试在 `{read,skipped}` 形状下通过。
- **AC3**：`pnpm e2e:charters` 仍 16/16；`pnpm check` 绿。
- **AC4**：`--scenario all` 的剩余已知红（`US-V8-10/16` 需 `--inspector`、`US-V8-12-shared` 凭据门）在落地记录与未验证边界里列清，不假装全绿。

## 落地记录

- **开工** 2026-12-31：`probes/e2e/snapshot-read.ts`（共享 reader）+ runner 改读 + contract 单测 + 资产表。
- **变更**：新增 [`snapshot-read.ts`](../../../probes/e2e/snapshot-read.ts)（`readSnapshotSources` 只认 `{read, skipped}`，旧数组形状显式抛；`snapshotJargonLeaks` 见卡 1）；`runner.ts` US-V8-11 改用它，并在读血缘前展开 `<details data-testid="hub-sources-lineage">`（V12 默认折叠）＋ 对 `friendlyFileTitle` 的 doc 标题做数据掩码；US-V8-11 的 EN glyph fit 可选条件（该 fixture 没有 sessions，`enGlyphs=0`；有则断言 `scrollWidth<=clientWidth`）；`docs/verification/E2E-ASSET-MAP.md` 目录行补 `snapshot-read`；`tests/probes/snapshot-read.unit.test.ts` 新 contract 测试。
- **红**：`US-V8-11` 第 3 步 `TypeError ... is not iterable`（`runtime/e2e-runs/20261231-174025-us-v8-11/report.md`，`overview.sources` 为 `{read,skipped}` 却被 `...` 展开）；修掉后又出 `lineageResidualCjkCount=20`（折起来读不到）→ 展开后 `岚山港 · 方案交流` 等 doc 标题 → 加 friendlyFileTitle 掩码 → 绿。
- **绿**：`node probes/e2e/runner.ts --scenario US-V8-11` PASS（3 steps 58 reqs 11.9s，`20261231-215939-us-v8-11`；chromeLen=169 studioLen=1825 bayLen=1039）；`node --test tests/probes/snapshot-read.unit.test.ts` 2/2；`node probes/e2e/runner.ts --check-charters` 16/16；US-V8-14 PASS。

**逐条验收**
1. AC1 — pass — `20261231-215939-us-v8-11/report.md`：en-l0-sweep / en-drawer-and-sandbox / en-studio-and-configbay 3/3 pass（chromeLen=169, bayLen=1039）。
2. AC2 — pass — `readSnapshotSources` 单测（`{read,skipped}` 通过、旧数组 throw）；`runner.ts` 不再对 `sources` 做数组展开。
3. AC3 — pass — `--check-charters` 16/16；`pnpm check:full` 见 gates。
4. AC4 — pass — 未验证/已知红写明：`US-V8-10/16` 需 `--inspector`（charter requiresInspector）；`US-V8-12-shared` 是 shared profile 无模型凭据的「开始使用」模态阻挡（12-29 已红，既有）；`--scenario all` 不宣称全绿。

审查：通过 — 独立 Fresh-Context `Spec`（spec-review，2026-12-31）∥ `Standards`（standards-review，2026-12-31）；Spec 判本卡 AC1–AC3 PASS；P2 wording（逃逸面「非数组」矛盾）已改为 fail-loud 文案。

**未验证边界**：`--scenario all --inspector` 未跑（US-V8-12-shared 凭据门仍在）；真实浏览器外的 EN 视觉。

```json issue-evidence
{
  "changes": ["probes/e2e/snapshot-read.ts", "probes/e2e/runner.ts", "tests/probes/snapshot-read.unit.test.ts", "docs/verification/E2E-ASSET-MAP.md", "docs/verification/VERIFICATION.md"],
  "criteria": [
    {"criterion": "AC1 US-V8-11 三步全 pass", "result": "pass", "evidence": "runtime/e2e-runs/20261231-215939-us-v8-11/report.md"},
    {"criterion": "AC2 共享 reader 只认 {read,skipped}，旧形状显式红", "result": "pass", "evidence": "tests/probes/snapshot-read.unit.test.ts + runner.ts readSnapshotSources"},
    {"criterion": "AC3 charters 16/16 + check 绿", "result": "pass", "evidence": "node probes/e2e/runner.ts --check-charters（16/16）+ pnpm check:full"},
    {"criterion": "AC4 剩余已知红如实列出", "result": "pass", "evidence": "本记录未验证边界：US-V8-10/16 requiresInspector、US-V8-12-shared 凭据门"}
  ],
  "gates": [{"command": "pnpm check:full", "exit": 0}, {"command": "node probes/e2e/runner.ts --scenario US-V8-11", "exit": 0}, {"command": "node probes/e2e/runner.ts --check-charters", "exit": 0}],
  "unverified": ["US-V8-12-shared（shared profile 无模型凭据，12-29 起既有红）", "US-V8-10/16 requiresInspector（需 --inspector）", "真实 LLM"]
}
```

## 反例走查

- 执行者：Fresh-Context Spec（spec-review）∥ Standards（standards-review），2026-12-31。
- 命令：`node probes/e2e/runner.ts --scenario US-V8-11`、`--check-charters`、`node --test tests/probes/snapshot-read.unit.test.ts`。
- 结果：Spec 判 AC1–AC3 PASS、AC4 记录待写；P2 wording（逃逸面「非数组」与 throw 矛盾）。
- 发现：已改逃生面文案为 fail-loud；已写的落盘记录列出剩余已知红。
- 未覆盖：`--scenario all --inspector`、`US-V8-12-shared`（shared 凭据门）、真实 LLM。

## 关闭条件

- AC1–AC4 满足，`json issue-evidence` 与 `审查：通过 — …` 齐；同变更归档本卡与研究（如无其他消费者）。

去向：implemented — [V12 现实走查整改 Note](../../../notes/implemented/architecture/2026-12-31-v12-reality-audit-remediation.md)
